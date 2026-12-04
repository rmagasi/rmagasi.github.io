---
title: "Certificate looks perfect, still ERR_CERT_COMMON_NAME_INVALID: the invisible newline in the SAN"
date: 2026-12-07 09:00:00 +0200
author: robert
categories: ["Citrix", "Troubleshooting"]
tags: ["certificates", "tls", "san", "storefront", "director", "secure-xml", "powershell"]
description: "A new certificate for StoreFront, the Delivery Controllers, Web Studio and Director was rejected by every client although the SAN looked right. The SAN ended in a line feed, and a few lines of PowerShell prove it."
image:
  path: /assets/img/posts/og-invisible-newline-in-certificate-san.png
  alt: "Certificate SAN with an invisible trailing line feed"
---

The certificate on StoreFront and the Delivery Controllers had to be replaced. The same certificate also serves Web Studio, Director and the Secure XML traffic between StoreFront and the controllers. After binding the new one, the browser rejected it, although the name in the certificate was right. Only the raw bytes of the SAN showed why.

> **Quick answer**
>
> If a certificate with a correct-looking SAN is rejected with a name mismatch, look at the raw SAN bytes, not the text. A trailing `0a` means the certificate request carried a line feed, so no hostname can ever match. Reissue with a clean SAN.
{: .prompt-tip }

## The Situation

I noticed the problem when I opened Web Studio and Director in the browser. Edge showed `Not secure` and the DevTools Security panel reported this:

```plaintext
net::ERR_CERT_COMMON_NAME_INVALID
```

`curl.exe` on Windows, which uses Schannel, failed as well:

```plaintext
schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322)
- The target principal name is incorrect.
```

Two different TLS stacks, same verdict: the name does not match. Yet everything I could see looked fine. The server was reached as `web01.app.example.com`, the SAN showed `DNS Name: web01.app.example.com`, and the certificate was valid, freshly issued and really presented by the server.

**Environment**

- Certificate issued by an internal enterprise CA
- Used by StoreFront and the Delivery Controllers: Web Studio, Director and Secure XML over HTTPS
- Clients: Edge (Chromium), `curl.exe` with Schannel

## What I Tried First

The usual suspects were ruled out quickly:

- **Missing SAN.** This is the classic cause of this error, because modern clients ignore the CN whenever a SAN exists. The SAN was there and showed the right name.
- **Stale browser state.** A fresh tab with DevTools open showed the same error.
- **A node still serving the old certificate.** Every IP behind the name presented the same new certificate.

Two independent TLS stacks agreeing on a mismatch told me the problem was in the certificate itself.

## The Solution

### Why you cannot see it

Certificate viewers render the SAN as text. A trailing line feed renders as nothing, so the name with and without it looks identical in a single-line field. The screenshots in this post come from two lab certificates I built to reproduce the problem, one with a clean SAN and one with a trailing line feed.

![Windows certificate viewer showing the SAN of the broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-viewer.png){: w="500" }
_The Windows certificate viewer shows the SAN of the broken lab certificate. Nothing hints at the extra byte._

### Look at the bytes

Export the certificate as DER (`.cer`) and read the raw SAN extension:

```powershell
$c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 'C:\temp\suspect.cer'
$san = $c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }
($san.RawData | ForEach-Object { $_.ToString('x2') }) -join ' '
$name = [Text.Encoding]::ASCII.GetString($san.RawData[4..($san.RawData.Length-1)])
'Length: ' + $name.Length
'Last character code: ' + [int][char]$name[-1]
```

A correct SAN for `web01.app.example.com` looks like this:

```plaintext
30 17 82 15 77 65 62 30 31 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d
Length: 21
Last character code: 109
```

The broken certificate looked like this:

```plaintext
30 18 82 16 77 65 62 30 31 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d 0a
Length: 22
Last character code: 10
```

The bytes are a small DER structure. Here is the broken one, piece by piece:

| Bytes | Meaning |
|-------|---------|
| `30 18` | A sequence (the list of names). `0x18` = 24 bytes follow |
| `82 16` | One name of type dNSName (`82`). `0x16` = 22 characters follow |
| `77 65 62 ... 6d` | The text `web01.app.example.com`, 21 characters |
| `0a` | A line feed, the 22nd character |

In the correct certificate the same fields read `30 17`, `82 15` and no `0a`. Hostname matching compares exact strings, so a 22-character name can never equal a 21-character hostname. `certutil -v -dump suspect.cer` prints the same bytes if you would rather not use PowerShell.

![PowerShell output for a good and a broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-bytes.png){: w="750" }
_Both lab certificates side by side. The broken one is one byte longer and ends in `0a`._

The screenshot also shows the only visual hint I found. `Format($false)` on the SAN extension prints an empty line after the name for the broken certificate, and none for the good one.

> To see what a live server presents without exporting anything, run `curl.exe -v https://web01.app.example.com/`. On Windows it names the exact reason, as in the error above.
{: .prompt-tip }

### Fix the request, not the server

The certificate authority signed what it received, so the fault sits in the request. A trailing line feed typically comes from a copy and paste, from a value read from a text file or command output that kept its line break, or from a script variable that was never trimmed. In my case it was most likely a copy and paste, but I did not verify that.

1. Roll back to the previous certificate and rebind it everywhere the new one was bound
2. Check the CSR before submitting it: `certutil -dump request.csr`, or `openssl req -in request.csr -noout -text`
3. Reissue, check the issued certificate with the script above, then roll it out
4. Ask the CA admin to revoke the faulty certificate

A cheap guard for the workflow is to fail on non-printable characters in any name:

```powershell
$bad = $name.ToCharArray() | Where-Object { [int]$_ -lt 32 -or [int]$_ -gt 126 }
if ($bad) { 'Non-printable character found in SAN' }
```

## Why it matters beyond the browser

The browser warning is the visible part. The same certificate secures Secure XML between StoreFront and the controllers, and StoreFront validates it like any other client. The StoreFront event log showed errors about HTTPS connection problems. That is what a certificate that cannot match its own name looks like to a service that validates it.

## The Result

I rolled back to the previous certificate. The root cause was proven with the raw bytes of the SAN, not guessed from error messages, and the reissue with a clean SAN is the next step.

- Compare bytes, not pixels. "It looks right" is not a test
- Check the SAN, not the CN, because modern clients ignore the CN when a SAN exists
- Test with a second TLS stack such as Schannel. Two stacks that agree beat any viewer

## Related

- [Renewing your Citrix SSL certificate? Don't forget the Cloud Connectors](/posts/cloud-connector-ssl-renewal/) - the same rule applies there: check every place the certificate is bound, and test the result from the client side before calling it done

## Sources

- [RFC 6125 - Representation and Verification of Domain-Based Application Service Identity](https://datatracker.ietf.org/doc/html/rfc6125)
- [RFC 2818 - HTTP Over TLS](https://datatracker.ietf.org/doc/html/rfc2818)
- [Chromium: Intent to Remove - Support for commonName matching in certificates](https://groups.google.com/a/chromium.org/g/security-dev/c/IGT2fLJrAeo)
- [Eric Lawrence - Chrome deprecates Subject CN matching](https://textslashplain.com/2017/03/10/chrome-deprecates-subject-cn-matching/)

---

<br>

*Verified against the environment described above in December 2026.*

<br>

*Seen a certificate that looked right and still failed, or found a nicer way to catch this before binding? Reach out on [LinkedIn](https://www.linkedin.com/in/robertmagasi/).*

<br>

> *This post was written with assistance from Claude (Anthropic) as a drafting and editing tool. All technical content, solutions, and recommendations reflect my own hands-on experience and professional judgment.*
