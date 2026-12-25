---
title: "igel-mcp Is Out: Ask Your IGEL UMS Which Setting Really Applies"
date: 2026-12-15 22:00:00 +0100
last_modified_at: 2026-12-25 00:00:00 +0100
author: robert
categories: ["IGEL", "AI"]
tags: ["igel", "igel-ums", "mcp", "ai", "claude", "open-source", "igel-os-12"]
description: "igel-mcp 0.1.0 is public: a read-only MCP server that lets an AI assistant answer questions about an IGEL UMS from its database and the IMI, including which setting applies on a device and why."
image:
  path: /assets/img/posts/og-igel-mcp-release.png
  alt: "igel-mcp Is Out: Ask Your IGEL UMS Which Setting Really Applies"
---

Which of your IGEL devices carry settings that somebody made on the device itself, instead of in a profile? The UMS knows. It just has no place where you can ask.

In my lab the answer took one sentence. All three devices carry a keyboard layout of their own, Swiss German, left over from the setup assistant on first boot. On one of them a profile overrides it with German. Nobody had decided that.

That question is why igel-mcp looks different from what I announced in [November](/posts/igel-ums-mcp-server/). It's public now, version 0.1.0, open source under Apache 2.0: [github.com/rmagasi/igel-mcp](https://github.com/rmagasi/igel-mcp). Since 18 December the project also has a website, [igel-mcp.com](https://igel-mcp.com). You can download the installer from the [releases page](https://github.com/rmagasi/igel-mcp/releases).

> **Update, 25 December:** the current version is 0.1.4. From this version on the Windows files are signed, Windows shows the publisher "Open Source Developer Robert Daniel Magasi". Use the newest release. The first two versions had bugs in the setup: the wizard of 0.1.0 could stop the workspace of Claude Desktop from starting, and an update with 0.1.0 or 0.1.1 while igel-mcp was running could leave a broken install. The repairs for both are in the [troubleshooting page](https://github.com/rmagasi/igel-mcp/blob/main/docs/troubleshooting.md).
{: .prompt-info }

> **First release, not production ready.** This is the very first public version of igel-mcp, and I expect issues. Try it in a lab first, with a UMS you have a backup of. If something breaks or an answer looks wrong, please [open an issue on GitHub](https://github.com/rmagasi/igel-mcp/issues). That's how it gets fixed.
{: .prompt-warning }

## What Changed Since November

In November the plan was the IMI, the documented REST API of the UMS, and nothing else. The IMI can tell you that a profile is assigned to a device. It can't tell you what's in the profile, which of four competing profiles wins, or what the device does when no profile says anything. For that there's only one source, the UMS database.

So igel-mcp now reads both. The database gives the detail, the IMI gives live checks. It works with SQL Server, PostgreSQL and the embedded database, and everything is still read-only.

## What You Can Ask Now

For me the most useful one is the question from the top of this post: which devices carry settings made on the device itself instead of in a profile? Somebody changes a value in the local Setup, or the setup assistant leaves one behind, and from then on that device behaves a little differently from the rest. In the UMS that's very hard to find out. You'd have to open device after device and compare. With igel-mcp it's one question for the whole fleet, and every hit says whether the device's own value is active or overridden by a profile.

The other examples from the README:

- How many devices are online, and which IGEL OS versions run in the fleet?
- Which keyboard layout applies on this device, and where does it come from?
- Which profile sets the wallpaper, and where is the time zone configured?
- What differs between these two profiles, and why do these two devices behave differently?
- What is left lying around: unused profiles, empty directories, devices no profile reaches?
- Which profiles reach the most devices, and what would a change to this profile touch?
- Is the fleet on one version, and which devices are behind?
- Which licenses expire in the next 30 days?
- Which apps failed to install, and on which devices?
- Is this device reachable right now?
- Who logged in on this device last week?
- How many devices are in this directory, including all subdirectories?
- Document this UMS: directories, profiles, assignments, views.

That's a start, not the limit. You can ask much more. Combine questions, follow up on an answer, and challenge it. If it gets something wrong, I want to know.

Each answer names its source: the profile, the directory it's assigned to, or the device itself. Settings come with the place where you find them in the Setup, such as "User Interface > Input > Keyboard".

There are 37 tools. The two that return the login history are off until you turn them on. Who signed in where and when is personal data, and with an AI app it leaves your network like every other answer.

igel-mcp also brings a [skill for Claude](https://github.com/rmagasi/igel-mcp/tree/main/skills/igel-ums). It tells Claude which tool answers which question, how IGEL profiles take priority over each other, and how to read the data. The server hands the skill out over MCP itself, and for the apps that don't read it from there yet, a copy is in the repo.

## Read-Only Has to Hold Without Trusting the AI

"The assistant only reads" is a sentence I wouldn't accept from anyone else's tool without asking how.

The database login has SELECT permission and nothing more. Columns that hold passwords, keys and tokens are locked for that login in the database itself. On top of that igel-mcp lets exactly one SELECT statement through and masks encrypted settings in every answer. The embedded database is the weak spot: Apache Derby can't lock single columns, so there igel-mcp alone refuses every query that touches a secret.

The strongest objection is a different one. IGEL doesn't support direct access to the UMS database, and the schema isn't documented. A UMS update can rename a table and nobody will tell you. I can't make that go away. igel-mcp carries the list of tables and columns of the version I tested, 12.15, and reads nothing that isn't on it. On any other version every database answer says so. Whether the next UMS release breaks three tools or none, I don't know yet.

## Two Ways to Run It

On your admin PC, next to the AI app. That fits when the UMS database is a SQL Server or PostgreSQL you can reach.

Or on the UMS server as a Windows service, with the admin PCs connecting over HTTPS. That's the only way with the embedded database, and no database port has to be opened to anyone. One setup.exe with a wizard covers both, no Python needed.

## What I Promised in November

Cleaner, tested on a much larger fleet, easy to install. Two of three.

I don't have a large fleet. I tested against 20,000 generated devices, and the reports answered in about a second. Generated data isn't a real fleet. It has no ten-year-old profiles and no devices that last called home in 2023. If you run igel-mcp against a real UMS with a few thousand devices, I'd like to hear what it does.

Two things to know before you install it. The Windows files aren't signed, so Windows shows "Unknown publisher". Free code signing for open source needs a project with a public track record, and igel-mcp is a day old. Until that changes, check your download against the checksums in the release. And my lab SQL Server is version 2025, which IGEL doesn't list for UMS 12.15.

**Tested with**

- IGEL UMS 12.15.100 on Windows Server 2025 and on Ubuntu 24.04
- UMS database on SQL Server 2025, PostgreSQL 16 and the embedded database
- IGEL OS 12.10.1 on three virtual devices
- Claude Desktop on Windows 11

This is a community project. It is not affiliated with or endorsed by IGEL.

> It only reads, but that's my claim, and you should be able to check it before you believe it.
{: .prompt-info }

## Related

- [MCP Server for IGEL? Coming Soon](/posts/igel-ums-mcp-server/) - the announcement this post answers, with the reasons for building a server instead of letting an assistant write scripts.
- [IGEL OS 12 and Citrix: Post-Session Logoff Was the Wrong Fix](/posts/igel-os-12-citrix-soft-logoff/) - the fix there is a single setting in a profile, and finding where such a setting is made is what the setting finder does.

## Sources

- [igel-mcp website](https://igel-mcp.com)
- [igel-mcp on GitHub](https://github.com/rmagasi/igel-mcp)
- [igel-mcp releases and downloads](https://github.com/rmagasi/igel-mcp/releases)
- [IGEL KB, IGEL Management Interface](https://kb.igel.com/en/igel-management-interface/current/)
- [Model Context Protocol](https://modelcontextprotocol.io)

---

<br>

*Verified in my lab against the environment described above in December 2026.*

<br>

*Running it against a real fleet, or stuck in the setup? Reach out on [LinkedIn](https://www.linkedin.com/in/robertmagasi/).*

<br>

> *This post was written with assistance from Claude (Anthropic) as a drafting and editing tool. All technical content, solutions, and recommendations reflect my own hands-on experience and professional judgment.*
