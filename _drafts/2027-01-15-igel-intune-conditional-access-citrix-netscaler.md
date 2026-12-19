---
title: "IGEL OS, Intune Compliance and Citrix: Does Conditional Access Survive NetScaler and a Reboot?"
date: 2027-01-15 09:00:00 +0200
categories: ["IGEL", "Security"]
tags: ["intune", "conditional-access", "entra-id", "netscaler", "citrix-workspace-app", "nfactor", "device-trust"]
author: robert
description: "Intune compliance on IGEL OS works for AVD. This post tests whether the same device signal reaches Entra through NetScaler SAML, in Edge and in Workspace app, and what a reboot does to it."
image:
  path: /assets/img/posts/og-igel-intune-conditional-access-citrix-netscaler.png
  alt: "IGEL OS, Intune compliance and Conditional Access in front of Citrix and NetScaler"
---

<!-- STATUS: outline + lab plan only, saved 2026-12-19. The post cannot be finished
     before the lab run, the three key answers (CWA with Edge, browser path, reboot)
     are unproven. The date 2027-01-15 is a placeholder, change it when the plan is clear.
     Open points:
     - Category pair ["IGEL", "Security"]: "Security" would be a new second-level category.
     - Rasmus Lindberg's finding comes from the IGEL community Slack, ask him before naming him.
     - OG image does not exist yet. -->

<!-- INTRO (no heading)
     The community question: only UMS-managed IGEL devices may launch Citrix through
     NetScaler Gateway. The device certificate path is one option. This post tests the
     Intune compliance path: custom compliance script, Entra as SAML IdP, Conditional
     Access requiring a compliant device. 2-4 sentences. -->

<!-- QUICK ANSWER - fill in after the lab: which client carries the device signal,
     and what breaks after a reboot. -->

> **Quick answer**
>
> TODO after the lab run.
{: .prompt-tip }

## The Situation

<!-- Goal, why a device signal is wanted in front of Citrix, who asked.
     Then the Environment block with versions recorded in the lab. Never estimate a build. -->

**Environment**

- IGEL OS:
- Microsoft Intune app (IGEL App Portal):
- Microsoft Edge app:
- Citrix Workspace app for Linux:
- NetScaler:
- UMS:

## What Already Exists

<!-- Credit Fredrik Brattstig's posts from Nov/Dec 2024: Intune agent plus a custom
     compliance script that fingerprints the UMS certificate, for AVD, Windows 365 and
     Edge SaaS. The IGEL community HOWTO carries the script. None of them covers Citrix,
     NetScaler, Workspace app or reboot behaviour. This post starts where those stop. -->

## The Idea

<!-- Intune agent + custom compliance script (UMS fingerprint) + nFactor with Entra ID
     as SAML IdP + Conditional Access "require device marked as compliant".
     One draw.io diagram of the sign-in flow: client, NetScaler, Entra, Intune. -->

## Why the Client Matters

<!-- - Microsoft lists only Microsoft Edge for device policies on Linux, and the user
       must be signed in to the Edge profile.
     - Workspace app for Linux signs in through a built-in WebKitGTK window by default.
     - From CWA 2604, AADSSOWithFido2AuthenticationEnabled in AuthManConfig.xml moves the
       Entra step to the system browser. Citrix names Conditional Access requiring a
       specific browser as a reason. Edge is a valid browser from 2601.
     - IGEL KB: all browsers authenticate, but full SSO from the IGEL Entra login
       currently works only with Chromium.
     - Open question the lab answers: does that Edge window carry the device identity
       through NetScaler SAML? -->

## What I Tested

<!-- Results table from the lab, one row per route:
     | Client | Device ID in sign-in log | Compliant flag | Result |
     Routes: Edge signed in + ICA launch, Edge not signed in, Chromium,
     CWA default (WebKitGTK), CWA with FIDO2 method and Edge,
     CWA with Entra ID SSO via system browser. -->

## The Reboot Question

<!-- What persists and what is lost after reboot and after logoff.
     Community report: device stays enrolled in Intune, local side shows unverified and
     wants a manual sign-in. Hypothesis: registration persists
     (/userhome/.local/state/microsoft-identity-broker/), the user sign-in does not.
     Second possible cause: broker 2.0.2+ re-registers devices with new IDs.
     State clearly whether this is by design or a product gap. -->

## Limits You Should Know

<!-- - Linux enrollment needs an interactive user sign-in per device, no kiosk or bulk mode.
     - IGEL OS is not on Microsoft's supported distro list for Intune on Linux.
     - Linux compliance scripts run in user context. /wfs/igel-rmagent is root-only on
       newer images (Citrix deviceTRUST KB), so the community script path may not be readable.
     - The fingerprint check is posture, not attestation. The UMS CA certificate is public
       material. Result of the negative test (generic Ubuntu VM) goes here. -->

## The Result

<!-- Recommendation: when the Intune compliance path is worth it, when the device
     certificate or EPA is the better choice. -->

## Lab Test Plan

<!-- Working section, remove before publishing. -->

**Baseline**

1. Install the Edge, Microsoft Intune and CWA apps from the App Portal. Record all versions.
2. Root shell: list the broker and intune-portal versions. Check whether `dsreg` exists (points to the new C++ broker).

**Enrollment and script**

3. Enroll per the IGEL Quick Start (Edge sign-in, then Intune app sign-in).
4. As `user`, test read access to `/wfs/ca-certs/tls/ums_ca.pem` and `/wfs/igel-rmagent/trust-store/est/est-ca.pem`. Run the openssl fingerprint command by hand.
5. Deploy the custom compliance policy. Note the time to compliant and the syslog entries tagged `igel-intune-compliance-check`.

**Reboot behaviour**

6. Before and after a reboot, list `/userhome/.local/state/microsoft-identity-broker/`, `/etc/ssl/private`, the keyring and the Edge profile directory. Note which are links into `/wfs`.
7. After the reboot record the Intune app state, the Intune portal state (enrolled, compliant, last check-in) and whether Edge is still signed in.
8. Repeat with logoff only, and with IGEL Entra SSO login enabled.

**Conditional Access through NetScaler**

9. Build a Gateway vserver with nFactor SAML to Entra and a Conditional Access policy on that enterprise app requiring a compliant device, scoped to one test user.
10. Test each route and capture the Entra sign-in log (device ID, compliant flag, client app, browser):
    - Edge signed in to the profile, then the ICA launch
    - Edge not signed in
    - Chromium
    - CWA with the Default method (WebKitGTK)
    - CWA with the FIDO2 method and browser set to Edge
    - CWA with Entra ID SSO through the system browser
11. Repeat the two Edge-based routes after a reboot and with a second user.
12. Negative test: enroll a generic Ubuntu VM, place the UMS CA certificate at the expected path and check whether it becomes compliant.

## Related

<!-- Two to four links to published posts, each with the reason. Add when writing. -->

## Sources

- [IGEL blog - Microsoft Intune on IGEL App Portal: custom compliance scripts for Entra Conditional Access](https://www.igel.com/blog/microsoft-intune-on-igel-app-portal-custom-compliance-scripts-for-entra-conditional-access-with-igel-os/)
- [VirtualBrat - Microsoft Intune on IGEL, Entra Conditional Access with IGEL OS 12](https://virtualbrat.com/2024/11/20/microsoft-intune-on-igel-entra-conditional-access-with-igel-os-12-to-control-access-to-azure-virtual-desktop-and-windows-365-check-this-demo/)
- [IGEL Community Docs - HOWTO Microsoft Intune](https://igel-community.github.io/IGEL-Docs-v02/Docs/HOWTO-Microsoft-Intune/)
- [IGEL KB - Quick Start Guide: Onboarding with Microsoft Intune](https://kb.igel.com/en/igel-apps/current/quick-start-guide-onboarding-with-microsoft-intune)
- [IGEL KB - Configuration of the Citrix Workspace App on IGEL OS](https://kb.igel.com/en/igel-apps/current/configuration-of-the-citrix-workspace-app-on-igel-)
- [Microsoft Learn - Conditional Access conditions, supported browsers](https://learn.microsoft.com/entra/identity/conditional-access/concept-conditional-access-conditions#client-apps)
- [Microsoft Learn - Microsoft single sign-on for Linux](https://learn.microsoft.com/entra/identity/devices/sso-linux)
- [Microsoft Learn - Deployment guide: Manage Linux devices in Intune](https://learn.microsoft.com/intune/fundamentals/platform-guide-linux)
- [Microsoft Learn - Custom compliance discovery scripts](https://learn.microsoft.com/intune/device-security/compliance/create-custom-script)
- [Citrix docs - Citrix Workspace app for Linux, About this release](https://docs.citrix.com/en-us/citrix-workspace-app-for-linux/whats-new.html)
- [Citrix deviceTRUST KB - IGEL OS 12, No IGEL Properties](https://docs.citrix.com/us/en/device-trust/25-3/knowledge-base/general/support/igel-os-12-no-igel-properties.html)

---

<br>

*Verified in a lab environment in <!-- Month YYYY -->.*

<br>

*Running Intune compliance on IGEL in front of Citrix, or solved the device trust question another way? Reach out on [LinkedIn](https://www.linkedin.com/in/robertmagasi/).*

<br>

> *This post was written with assistance from Claude (Anthropic) as a drafting and editing tool. All technical content, solutions, and recommendations reflect my own hands-on experience and professional judgment.*
