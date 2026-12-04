---
title: "Certificate looks perfect, still ERR_CERT_COMMON_NAME_INVALID: the invisible newline in the SAN"
date: 2026-12-07 09:00:00 +0200
author: robert
categories: ["Citrix", "Troubleshooting"]
tags: ["certificates", "tls", "san", "storefront", "director", "secure-xml", "powershell"]
description: "A new certificate for StoreFront, the Delivery Controllers, Web Studio and Director was rejected by the browser, curl and StoreFront although the SAN looked right. The SAN ended in a line feed, and a few lines of PowerShell prove it."
image:
  path: /assets/img/posts/og-invisible-newline-in-certificate-san.png
  alt: "Certificate SAN with an invisible trailing line feed"
---

The new certificate showed the right name, and the browser still rejected it for a name mismatch. Only the raw bytes of the SAN showed why.

> **Quick answer**
>
> If a certificate with a correct-looking SAN is rejected with a name mismatch, look at the raw SAN bytes, not the text. A trailing `0a` means the certificate request carried a line feed, so no hostname can ever match. Reissue with a clean SAN.
{: .prompt-tip }

## The Situation

The certificate on StoreFront and the Delivery Controllers was due for replacement. It also serves Web Studio, Director and the Secure XML traffic between StoreFront and the controllers. With the new one bound, I opened Web Studio and Director in the browser. Edge showed `Not secure` and the DevTools Security panel reported this:

```plaintext
net::ERR_CERT_COMMON_NAME_INVALID
```

`curl.exe` on Windows, which uses Schannel, failed as well:

```plaintext
schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322) - The target principal name is incorrect.
```

Two different TLS stacks, same verdict: the name does not match. Yet everything I could see looked fine. I reached the server as `web01.app.example.com`, the SAN showed `DNS Name=web01.app.example.com`, and the certificate was valid, freshly issued and the one the server actually presented.

**Environment**

- Certificate issued by an internal enterprise CA, requested with the Certificates MMC snap-in (Request New Certificate)
- Used by StoreFront and the Delivery Controllers: Web Studio, Director and Secure XML over HTTPS
- Clients: Edge (Chromium), `curl.exe` with Schannel, the StoreFront Telemetry Service (.NET)

## What I Tried First

I ruled out the usual suspects first:

- **Missing SAN.** This is the classic cause of this error. Chromium-based browsers match the hostname against the SAN only and have ignored the CN since Chrome 58. The SAN was there and showed the right name.
- **Stale browser state.** A fresh tab with DevTools open showed the same error.
- **A node still serving the old certificate.** Every IP behind the name presented the same new certificate.

That left the certificate itself.

## The Solution

### Why you can't see it

Certificate viewers render the SAN as text. A trailing line feed renders as nothing, so the name with and without it looks identical in a single-line field. The screenshots in this post come from two lab certificates I built to reproduce the problem, one with a clean SAN and one with a trailing line feed. Both carry a single name to keep the bytes readable.

![Windows certificate viewer showing the SAN of the broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-viewer.png){: w="500" }
_The Windows certificate viewer shows the SAN of the broken lab certificate. Nothing hints at the extra byte._

### Look at the bytes

Export the certificate as DER (`.cer`) and read the raw SAN extension:

```powershell
$c = New-Object Security.Cryptography.X509Certificates.X509Certificate2 'C:\temp\suspect.cer'
$san = $c.Extensions | Where-Object { $_.Oid.Value -eq '2.5.29.17' }
$raw = $san.RawData
($raw | ForEach-Object { $_.ToString('x2') }) -join ' '

# Walk the list of names, one entry at a time
$i = 2
if ($raw[1] -ge 0x80) { $i += $raw[1] -band 0x7f }
while ($i -lt $raw.Length) {
    $tag = $raw[$i]
    $len = [int]$raw[$i + 1]
    $i += 2
    if ($len -ge 0x80) {
        $count = $len -band 0x7f
        $len = 0
        foreach ($b in $raw[$i..($i + $count - 1)]) { $len = $len * 256 + $b }
        $i += $count
    }
    if ($tag -eq 0x82 -and $len -gt 0) {
        $bytes = @($raw[$i..($i + $len - 1)])
        $text = -join ($bytes | ForEach-Object {
            if ($_ -gt 0x20 -and $_ -lt 0x7f) { [char]$_ } else { '\x{0:x2}' -f $_ }
        })
        'Name: ' + $text
        'Length: ' + $len
        'Last character code: ' + $bytes[-1]
    }
    $i += $len
}
```

The loop prints one block per DNS name, so it works for a certificate with one name or with twenty. A byte that is not a printable character shows up in the `Name` line as its hex code.

A correct SAN for `web01.app.example.com` looks like this:

```plaintext
30 17 82 15 77 65 62 30 31 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d
Name: web01.app.example.com
Length: 21
Last character code: 109
```

The broken certificate looked like this:

```plaintext
30 18 82 16 77 65 62 30 31 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d 0a
Name: web01.app.example.com\x0a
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

In the correct certificate the same fields read `30 17`, `82 15` and no `0a`. A client compares the hostname with the name in the certificate label by label, and only upper and lower case may differ ([RFC 9525, section 6.3](https://datatracker.ietf.org/doc/html/rfc9525#section-6.3)). A 22-character name can never equal a 21-character hostname. `certutil -v -dump suspect.cer` prints the same bytes if you'd rather not use PowerShell.

![PowerShell output for a good and a broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-bytes.png){: w="750" }
_Both lab certificates side by side. The broken one is one byte longer and ends in `0a`._

The screenshot also shows the only visual hint I found. `Format($false)` on the SAN extension prints an empty line after the name for the broken certificate, and none for the good one.

> For a second opinion on a live server, run `curl.exe -v https://web01.app.example.com/`. On Windows it uses Schannel and not the browser's TLS code, so it confirms or clears the name mismatch. It does not show the cause. For that you need the bytes.
{: .prompt-tip }

### Fix the request, not the server

The certificate authority signed what it received, so the fault sits in the request. A trailing line feed typically comes from a copy and paste, from a value read from a text file or command output that kept its line break, or from a script variable that was never trimmed. In my case the request was made with the Certificates MMC snap-in (Request New Certificate) and the SAN was pasted into the wizard, so the line feed must have come along with the paste.

1. Roll back to the previous certificate while it is still valid, and rebind it everywhere the new one was bound
2. Request the certificate again with a clean SAN. Type the name, or test the clipboard before pasting (see below)
3. Check the issued certificate with the script above before binding it anywhere
4. Ask the CA admin to revoke the faulty certificate

The MMC wizard sends the request straight to the CA, so there is no CSR file to inspect first. If your workflow does produce a CSR file, check its bytes too. `openssl req -in request.csr -noout -text` hides the line feed the same way the certificate viewer does and prints only an empty line after the name. `openssl asn1parse -in request.csr` prints the SAN as a hex dump, which must not end in `0A`.

A cheap guard is to test the clipboard before pasting. Define the function once, copy the name, then type `Test-ClipboardName`. Pasting the command instead would overwrite the name you want to test.

```powershell
function Test-ClipboardName {
    $name = Get-Clipboard -Raw
    if ($name -match '\A[A-Za-z0-9.-]+\z') { "Clean: $name" }
    else { Write-Warning 'The clipboard does not hold a clean DNS name' }
}
```

A clean name prints `Clean: web01.app.example.com`. A name with a line break, or anything else, gives the warning.

The pattern ends in `\z` on purpose. In .NET, `$` also matches before a line feed at the end of the string, so the usual `^...$` pattern accepts exactly the name this post is about. `-Raw` matters as well. Without it PowerShell splits the clipboard into lines, and the line feed is gone before the test sees it. The same pattern works in a script for every name that goes into a request.

## Why it matters beyond the browser

The browser warning is the visible part. The same certificate secures the XML traffic between StoreFront and the controllers. With the new certificate bound, the StoreFront servers logged errors like this one in the `Citrix Delivery Services` event log, source `Citrix StoreFront Telemetry Service`:

```plaintext
Category: StoreFrontTelemetryService.NFuseComms.BrokerClient
EventId: 0

NFuse request failed

Exception:
System.Net.Http.HttpRequestException: The SSL connection could not be established, see inner exception.
 ---> System.Security.Authentication.AuthenticationException: The remote certificate is invalid according to the validation procedure: RemoteCertificateNameMismatch
```

NFuse is the name the XML protocol between StoreFront and the controllers still carries, every XML request is an `NFuseProtocol` document. `RemoteCertificateNameMismatch` is how .NET words the verdict that Edge and curl had already given. A service has no warning page to show. It logs the error and the request fails.

## The Result

I rolled back to the previous certificate. The raw bytes of the SAN proved the root cause, and the reissue with a clean SAN comes next.

Two things I keep from this. "It looks right" is not a test, so compare bytes, not pixels. And a second TLS stack is worth the extra command: once Edge and Schannel had reported the same mismatch, the certificate was the suspect and not the browser.

## Related

- [Renewing your Citrix SSL certificate? Don't forget the Cloud Connectors](/posts/cloud-connector-ssl-renewal/) - the same rule applies there: check every place the certificate is bound, and test the result from the client side before calling it done

## Sources

- [RFC 9525 - Service Identity in TLS](https://datatracker.ietf.org/doc/html/rfc9525)
- [Chromium: Intent to Remove - Support for commonName matching in certificates](https://groups.google.com/a/chromium.org/g/security-dev/c/IGT2fLJrAeo)
- [Eric Lawrence - Chrome deprecates Subject CN matching](https://textslashplain.com/2017/03/10/chrome-deprecates-subject-cn-matching/)
- [Citrix CTX206063 - How Citrix XML Monitor works on NetScaler](https://support.citrix.com/external/article/206063/how-citrix-xml-monitor-works-on-netscale.html)
- [Microsoft Learn - Anchors in .NET regular expressions](https://learn.microsoft.com/en-us/dotnet/standard/base-types/anchors-in-regular-expressions)
- [Microsoft Learn - Get-Clipboard](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/get-clipboard?view=powershell-5.1)

---

<br>

*Diagnosis verified against the environment described above in December 2026, the line feed reproduced with lab certificates. The reissue is still open.*

<br>

*Seen a certificate that looked right and still failed, or found a nicer way to catch this before binding? Reach out on [LinkedIn](https://www.linkedin.com/in/robertmagasi/).*

<br>

> *This post was written with assistance from Claude (Anthropic) as a drafting and editing tool. All technical content, solutions, and recommendations reflect my own hands-on experience and professional judgment.*
