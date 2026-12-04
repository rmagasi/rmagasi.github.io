---
title: "Wildcard certificate looks perfect, still ERR_CERT_COMMON_NAME_INVALID: the invisible newline in the SAN"
date: 2026-12-08 09:00:00 +0200
author: robert
categories: ["Citrix", "Troubleshooting"]
tags: ["certificates", "tls", "san", "wildcard", "storefront", "schannel", "powershell"]
description: "A freshly issued wildcard certificate was rejected by Edge, curl and Windows although the SAN looked right. The SAN ended in a line feed, and a few lines of PowerShell prove it."
image:
  path: /assets/img/posts/og-invisible-newline-wildcard-certificate-san.png
  alt: "Wildcard certificate SAN with an invisible trailing line feed"
---

A new wildcard certificate went onto a set of servers and every client rejected it with a name mismatch. The name in the certificate was right, the hostname fit the wildcard, and every viewer I opened showed the correct SAN. It took the raw bytes of the extension to find out why.

> **Quick answer**
>
> If a wildcard certificate with a correct-looking SAN is rejected with a name mismatch, look at the raw SAN bytes, not the text. A trailing `0a` means the certificate request carried a line feed, so no hostname can ever match. Reissue with a clean SAN.
{: .prompt-tip }

## The Situation

An internal enterprise CA issued a new wildcard certificate, `*.app.example.com`, for several servers. The servers are reached by names like `web01.app.example.com`. After binding the certificate, Edge showed `Not secure` and the DevTools Security panel reported this:

```plaintext
net::ERR_CERT_COMMON_NAME_INVALID
```

`curl.exe` on Windows, which uses Schannel, failed as well:

```plaintext
schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322)
- The target principal name is incorrect.
```

Two different TLS stacks gave the same verdict: the name does not match. Nothing about the certificate looked wrong:

- The subject CN was `*.app.example.com`
- The SAN showed `DNS Name: *.app.example.com`
- A wildcard covers exactly one label, and `web01` is exactly one label
- The certificate was valid, freshly issued, and the server really presented it

**Environment**

- Certificate: wildcard, issued by an internal enterprise CA
- Clients: Edge (Chromium), `curl.exe` with Schannel, Windows PowerShell 5.1 with `SslStream`
- Intended use: StoreFront with HTTPS transport to load-balanced Delivery Controllers (Secure XML)

## What I Tried First

The usual suspects came first, and each one was ruled out:

- **CN instead of SAN.** Modern clients ignore the CN whenever a SAN exists, so a missing SAN is the classic cause of this error. The SAN was there and showed the right name.
- **Stale browser state.** The Security panel says "Reload to view details", so I opened a fresh tab, reloaded with DevTools open and compared the certificate shown by Edge. Same certificate, same error.
- **A different node serving an old certificate.** I resolved every IP behind the names and checked each one. All of them presented the same certificate, same thumbprint.
- **Wildcard rules.** One label, leftmost position, no public suffix. All fine.

Two independent TLS stacks agreeing on a mismatch told me the problem had to be in the certificate itself, not in the browser.

## The Solution

### Look at the bytes, not the text

Certificate viewers render the SAN as text. A trailing line feed renders as nothing, so `*.app.example.com` and `*.app.example.com` followed by a newline look identical in a single-line field. The only visual hint was in PowerShell: `Format($false)` on the SAN extension printed an empty line after the name.

Export the certificate as DER (`.cer`) and read the raw extension:

```powershell
$c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 'C:\temp\suspect.cer'
$san = $c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }
($san.RawData | ForEach-Object { $_.ToString('x2') }) -join ' '
$name = [Text.Encoding]::ASCII.GetString($san.RawData[4..($san.RawData.Length-1)])
'Length: ' + $name.Length
'Last character code: ' + [int][char]$name[-1]
```

A correct SAN for `*.app.example.com` looks like this:

```plaintext
30 13 82 11 2a 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d
Length: 17
Last character code: 109
```

The broken certificate looked like this:

```plaintext
30 14 82 12 2a 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d 0a
Length: 18
Last character code: 10
```

How to read it:

- `82` marks a dNSName and the byte after it is the length. `0x12` is 18 where 17 is expected
- The last byte `0a` is a line feed
- Hostname matching compares exact strings, so an 18-character name can never equal a 17-character pattern

`certutil -v -dump suspect.cer` prints the same bytes if you would rather not use PowerShell.

### Check what a server really serves

Do not rely on the browser alone. This script connects to the host, takes the certificate the server presents and asks Windows whether the name matches:

```powershell
$h = 'web01.app.example.com'
$global:err = $null
$tcp = New-Object Net.Sockets.TcpClient($h,443)
$cb = {
    param($s,$c,$ch,$e)
    $global:err = $e
    $true
}
$ssl = New-Object Net.Security.SslStream($tcp.GetStream(),$false,$cb)
$ssl.AuthenticateAsClient($h,$null,[Security.Authentication.SslProtocols]::Tls12,$false)
$c = [Security.Cryptography.X509Certificates.X509Certificate2]$ssl.RemoteCertificate
$san = $c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }
[pscustomobject]@{
    PolicyErrors = $global:err
    SanText      = $san.Format($false)
    SanHex       = (($san.RawData | ForEach-Object { $_.ToString('x2') }) -join '')
}
$ssl.Dispose()
$tcp.Dispose()
```

`PolicyErrors` shows `RemoteCertificateNameMismatch` when the name check fails. The callback accepts every certificate on purpose, so you see the result instead of an exception.

> Windows PowerShell 5.1 cannot negotiate TLS 1.3. If the server only allows TLS 1.3 the handshake is closed with "An existing connection was forcibly closed by the remote host". That is a protocol problem, not a certificate problem. Use PowerShell 7 with `'Tls12,Tls13'` instead.
{: .prompt-warning }

A quicker second opinion is `curl.exe -v https://web01.app.example.com/`. On Windows it names the exact reason, as in the error above.

### Fix the request, not the server

The certificate authority signed what it received, so the fault sits in the request. A trailing line feed typically comes from a value read from a text file or command output that kept its line break, from a pasted line, or from a script variable that was never trimmed.

<!-- TODO Robert: add the real cause here once known, or delete the sentence above. -->

1. Roll back to the previous certificate and rebind it on every server that received the new one
2. Check the CSR before submitting it: `certutil -dump request.csr`, or `openssl req -in request.csr -noout -text`
3. Reissue and test the issued certificate with the script above on one server, then roll it out
4. Ask the CA admin to revoke the faulty certificate

Add a cheap guard to your certificate workflow that fails on non-printable characters in any name:

```powershell
$bad = $name.ToCharArray() | Where-Object { [int]$_ -lt 32 -or [int]$_ -gt 126 }
if ($bad) { 'Non-printable character found in SAN' }
```

And trim input whenever a request is built from a file or a variable.

## Why it matters beyond the browser

The browser warning is the visible part. The bigger risk is service-to-service traffic. In this case the certificate was meant for Secure XML between StoreFront and several load-balanced Delivery Controllers over HTTPS. StoreFront validates the controller certificate like any other client. With a certificate that cannot match its own name, StoreFront is expected to mark the affected controllers as failed and bypass them for a while. With several controllers the service keeps working, but capacity and redundancy quietly disappear.

<!-- TODO Robert: add what StoreFront actually showed (event log entries, failed controllers) if you saw it, otherwise leave as it is. -->

A certificate that only works when someone clicks through a warning, or when validation is switched off, does not work.

## The Result

I rolled back to the previous certificate. The root cause was proven with the raw bytes of the SAN, not guessed from error messages, and the reissue with a clean SAN is the next step.

- Compare bytes, not pixels. "It looks right" is not a test
- Check the SAN, not the CN. Modern clients ignore the CN when a SAN exists
- Test with a second TLS stack such as Schannel, OpenSSL or .NET. Two stacks that agree beat any viewer
- Verify the CSR before submitting it and the certificate before binding it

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
