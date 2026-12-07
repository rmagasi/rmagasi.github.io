---
title: "Certificate looks perfect, still ERR_CERT_COMMON_NAME_INVALID: the invisible newline in the SAN"
date: 2026-12-08 09:00:00 +0200
author: robert
categories: ["Citrix", "Troubleshooting"]
tags: ["certificates", "tls", "san", "storefront", "director", "secure-xml", "powershell"]
description: "A new certificate for StoreFront, the Delivery Controllers, Web Studio and Director was rejected by the browser, curl and StoreFront although the SAN looked right. The SAN ended in an invisible newline, and a few lines of PowerShell prove it."
image:
  path: /assets/img/posts/og-invisible-newline-in-certificate-san.png
  alt: "Certificate SAN with an invisible trailing newline"
---

The new certificate showed the right name, and the browser still rejected it for a name mismatch. Only the raw bytes of the SAN showed why.

> **Quick answer**
>
> If a certificate with a correct-looking SAN is rejected with a name mismatch, look at the raw SAN bytes, not the text. A trailing `0a` means the certificate request carried a newline, so no hostname can ever match. Reissue with a clean SAN.
{: .prompt-tip }

## The Situation

The certificate on StoreFront and the Delivery Controllers was due for replacement. It also serves Web Studio, Director and the Secure XML traffic between StoreFront and the controllers. With the new one bound, I opened Web Studio and Director in the browser. Edge showed `Not secure` and the DevTools Security panel reported this:

```plaintext
net::ERR_CERT_COMMON_NAME_INVALID
```

`curl.exe` on Windows uses Schannel and not the browser's TLS code, so I ran the same test with it:

```powershell
curl.exe -v https://web01.app.example.com/ 2>&1 | Select-String 'TLS|SSL|schannel|subject|issuer|expire|start date|alt'
```

It failed as well:

```plaintext
schannel: disabled automatic use of client certificate
schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322) - The target principal name is incorrect.
curl: (60) schannel: SNI or certificate check failed: SEC_E_WRONG_PRINCIPAL (0x80090322) - The target principal name is incorrect.
More details here: https://curl.se/docs/sslcerts.html
```

Two different TLS stacks, same verdict: the name does not match. Yet everything I could see looked fine. I reached the server as `web01.app.example.com`, the SAN showed `DNS Name=web01.app.example.com`, and the certificate was valid, freshly issued and the one the server actually presented.

**Environment**

- Certificate issued by an internal enterprise CA, requested with the Certificates MMC snap-in (Request New Certificate)
- Used by StoreFront and the Delivery Controllers: Web Studio, Director and Secure XML over HTTPS
- Clients: Edge (Chromium), `curl.exe` with Schannel, the StoreFront Telemetry Service (.NET)

## What I Tried First

I ruled out the usual suspects first:

- **Missing SAN.** The classic cause, because Chromium has matched only the SAN and ignored the CN since Chrome 58. The SAN was there and showed the right name.
- **A node still serving the old certificate.** Every IP behind the name presented the same new certificate.

That left the certificate itself, so I compared the old certificate with the new one.

## The Solution

### Why you can't see it

Certificate viewers render the SAN as text. A newline is the invisible character that ends a line of text. Its byte is `0a`, also called line feed or LF. At the end of a name it renders as nothing, so the name with and without it looks identical in a single-line field. The screenshots come from two lab certificates I built to reproduce the problem, each with a single name: one clean, one with a trailing newline.

![Windows certificate viewer showing the SAN of the broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-viewer.png){: w="500" }
_The Windows certificate viewer shows the SAN of the broken lab certificate. Nothing hints at the extra byte._

### Look at the bytes

Export the certificate as DER (`.cer`) and read the raw SAN extension. I wrote this script together with Claude and tested it against my lab certificates:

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

The loop prints one block per DNS name and shows a non-printable byte as its hex code. For the broken certificate it printed:

```plaintext
30 18 82 16 77 65 62 30 31 2e 61 70 70 2e 65 78 61 6d 70 6c 65 2e 63 6f 6d 0a
Name: web01.app.example.com\x0a
Length: 22
Last character code: 10
```

The bytes are a small DER structure:

| Bytes | Meaning |
|-------|---------|
| `30 18` | A sequence (the list of names). `0x18` = 24 bytes follow |
| `82 16` | One name of type dNSName (`82`). `0x16` = 22 characters follow |
| `77 65 62 ... 6d` | The text `web01.app.example.com`, 21 characters |
| `0a` | A newline (line feed), the 22nd character |

In the correct certificate the same fields read `30 17`, `82 15` and no `0a`. A client compares hostname and certificate name label by label and ignores only case ([RFC 9525, section 6.3](https://datatracker.ietf.org/doc/html/rfc9525#section-6.3)), so a 22-character name can never equal a 21-character hostname. `certutil -v -dump suspect.cer` prints the same bytes without PowerShell.

![PowerShell output for a good and a broken certificate](/assets/img/posts/invisible-newline-in-certificate-san-bytes.png){: w="750" }
_Both lab certificates side by side. The broken one is one byte longer and ends in `0a`._

The screenshot also shows the only visual hint I found: `Format($false)` prints an empty line after the broken name.

### Fix the request, not the server

The certificate authority signed what it received, so the fault sits in the request. Mine was made with the Certificates MMC snap-in (Request New Certificate), and the SAN was pasted into the wizard. I don't know for certain how the newline got in. My best guess is that it came along with the paste: the stray byte is a lone `0a`, the line ending of Unix-style text, and not the `0d 0a` that Windows itself produces.

1. Roll back to the previous certificate while it is still valid, and rebind it everywhere the new one was bound
2. Request the certificate again with a clean SAN. Type the name, or test the clipboard before pasting (see below)
3. Check the issued certificate with the script above before binding it anywhere
4. Ask the CA admin to revoke the faulty certificate

The MMC wizard sends the request straight to the CA, so there is no CSR file to inspect first. If your workflow does produce one, `openssl asn1parse -in request.csr` prints the SAN as a hex dump, which must not end in `0A`.

A cheap guard is to test the clipboard before pasting. Define the function once, copy the name, then type `Test-ClipboardName`, because pasting the command would overwrite the name.

```powershell
function Test-ClipboardName {
    $name = Get-Clipboard -Raw
    if ($name -match '\A[A-Za-z0-9.-]+\z') { "Clean: $name" }
    else { Write-Warning 'The clipboard does not hold a clean DNS name' }
}
```

Two details matter. `\z` instead of `$`, because in .NET `$` also matches before a final newline and would accept exactly this name. And `-Raw`, because without it PowerShell splits the clipboard into lines and the newline is gone before the test sees it.

## Why it matters beyond the browser

The same certificate secures the XML traffic between StoreFront and the controllers. With it bound, the StoreFront servers logged errors like this in the `Citrix Delivery Services` event log, source `Citrix StoreFront Telemetry Service`:

```plaintext
Category: StoreFrontTelemetryService.NFuseComms.BrokerClient
NFuse request failed
System.Net.Http.HttpRequestException: The SSL connection could not be established, see inner exception.
 ---> System.Security.Authentication.AuthenticationException: The remote certificate is invalid according to the validation procedure: RemoteCertificateNameMismatch
```

NFuse is the XML protocol between StoreFront and the controllers, and `RemoteCertificateNameMismatch` is how .NET words the verdict Edge and curl had already given.

## The Result

I rolled back to the previous certificate, and the raw bytes of the SAN proved the root cause. A few days later we reissued the certificate with a clean SAN, and this time it worked.

What I keep from this: "it looks right" is not a test. Compare bytes, not pixels.

## Related

- [Renewing your Citrix SSL certificate? Don't forget the Cloud Connectors](/posts/cloud-connector-ssl-renewal/) - the same rule applies there: check every place the certificate is bound, and test the result from the client side before calling it done

## Sources

- [RFC 9525 - Service Identity in TLS](https://datatracker.ietf.org/doc/html/rfc9525)
- [Eric Lawrence - Chrome deprecates Subject CN matching](https://textslashplain.com/2017/03/10/chrome-deprecates-subject-cn-matching/)
- [Citrix CTX206063 - How Citrix XML Monitor works on NetScaler](https://support.citrix.com/external/article/206063/how-citrix-xml-monitor-works-on-netscale.html)
- [Microsoft Learn - Anchors in .NET regular expressions](https://learn.microsoft.com/en-us/dotnet/standard/base-types/anchors-in-regular-expressions)
- [Microsoft Learn - Get-Clipboard](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.management/get-clipboard?view=powershell-5.1)

---

<br>

*Verified against the environment described above in December 2026.*

<br>

*Seen a certificate that looked right and still failed, or found a nicer way to catch this before binding? Reach out on [LinkedIn](https://www.linkedin.com/in/robertmagasi/).*

<br>

> *This post was written with assistance from Claude (Anthropic) as a drafting and editing tool. All technical content, solutions, and recommendations reflect my own hands-on experience and professional judgment.*
