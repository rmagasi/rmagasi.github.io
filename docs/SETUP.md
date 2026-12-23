# How the blog works

**Site:** [robertmagasi.com](https://robertmagasi.com), *EUC Insights*
**Repo:** [`rmagasi/rmagasi.github.io`](https://github.com/rmagasi/rmagasi.github.io), branch `main`
**Last updated:** 2026-12-22, rewritten after the redesign

Reference for building, changing, publishing and repairing the blog. The [README](../README.md) has the
short version with the folder layout. This file is not published (`docs` is in the `exclude:` list of
`_config.yml`), but the repo is public: no secrets, no private addresses.

The Chirpy theme was removed on 22 December 2026. The version of this file that describes it is in the
git history before that date.

## Contents

1. [Overview](#1-overview)
2. [Run it locally](#2-run-it-locally)
3. [Write and publish a post](#3-write-and-publish-a-post)
4. [Configuration](#4-configuration)
5. [How a page is built](#5-how-a-page-is-built)
6. [Design](#6-design)
7. [What the script does](#7-what-the-script-does)
8. [Comments, analytics, contact form](#8-comments-analytics-contact-form)
9. [Search engines](#9-search-engines)
10. [GitHub Actions](#10-github-actions)
11. [The post editor](#11-the-post-editor)
12. [Problems and fixes](#12-problems-and-fixes)
13. [Undo the redesign](#13-undo-the-redesign)

## 1. Overview

A Jekyll site without a theme. Own layouts, two stylesheets and one script. GitHub Actions builds it and
GitHub Pages serves it. Posts are Markdown files, written by hand or in the post editor at `/editor/`.

| Part | Choice |
|---|---|
| Hosting | GitHub Pages, custom domain through `CNAME` |
| Generator | Jekyll 4.4, Ruby 3.3 |
| Plugins | `jekyll-archives`, `jekyll-seo-tag`, `jekyll-sitemap`, two small own ones in `_plugins/` |
| Fonts | Inter and JetBrains Mono in `assets/fonts/`, no other server involved |
| Code colours | Rouge at build time, highlight.js for PowerShell only (`assets/highlightjs/`) |
| Comments | [Giscus](https://giscus.app), stored in GitHub Discussions |
| Analytics | [GoatCounter](https://www.goatcounter.com/), no cookies |
| Contact form | [Formspree](https://formspree.io) |
| Editor sign-in | GitHub App plus a small Cloudflare Worker |

## 2. Run it locally

```bash
bundle install
bundle exec jekyll serve            # http://localhost:4000
bundle exec jekyll serve --drafts   # drafts included
```

Build and check it the way the deploy does:

```bash
JEKYLL_ENV=production bundle exec jekyll build
LANG=C.UTF-8 bundle exec htmlproofer _site --disable-external --ignore-missing-alt
```

## 3. Write and publish a post

1. Copy [`_drafts/post-template.md`](../_drafts/post-template.md), or start in the editor
2. Put the picture into `assets/img/posts/og-<slug>.png`, 1200x630 at double resolution (2400x1260)
3. Publish through the editor with the destination *Posts*, or commit the file to `_posts/`
4. The push starts the deploy. The post is live after about a minute

```yaml
---
title: "Post title"
date: 2026-12-22 09:00:00 +0100      # +0200 in summer time
author: robert
categories: ["Citrix", "Troubleshooting"]
tags: ["storefront", "certificates"]
description: "One sentence for search results, link previews and the post list."
image:
  path: /assets/img/posts/og-slug.png
  alt: "Shown as the caption below the picture"
---
```

| Field | Good to know |
|---|---|
| `title` | It makes the address, `/posts/:title/`. Changing it after publishing breaks every link to the post |
| `date` | A time later than the build hides the post until the next build after it |
| `categories` | One or two, title case. The first is the badge and the filter button on the home page |
| `tags` | Four to eight, lowercase with hyphens |
| `last_modified_at` | Shown as "Updated". A plugin overwrites it with the date of the last commit once the file has more than one commit |
| `toc: false`, `comments: false` | Switch off the contents list or the comments for one post |

**Drafts** in `_drafts/` are never published by themselves. The *Promote* button of the editor copies a
draft as it is, so a draft with a date of today or earlier goes live at once.

**If a title really has to change**, add a forwarding page to `redirects/`, the two files there show how.

**Pictures** are saved with a 256-colour palette, about half the size. The scripts for post pictures and
compression are in Robert's private `euc-insights-blog` skill, not in this repo.

The blog shows them much smaller than 2400 pixels, and browsers shrink text badly. So the deploy makes sharp
copies in the sizes the blog uses, with `tools/post_picture_sizes.py`, and `_includes/post-picture.html` offers
them. They are not in git. To see them on your own PC, run `python3 tools/post_picture_sizes.py` before the build
(needs Pillow). Without them the pages show the large picture. The large view and link previews always use it.

## 4. Configuration

`_config.yml` is short and commented. The settings with side effects:

| Key | Why it matters |
|---|---|
| `defaults`, `permalink: /posts/:title/` | Never change it, every link to a post depends on it |
| `kramdown`, `line_numbers: true` | The numbers are hidden by CSS, but the editor preview and the script expect this HTML |
| `comments.giscus` | The ids of the repo and the discussion category. `mapping: pathname` ties a discussion to the address of the post |
| `social_preview_image` | Used for every page without its own picture |
| `jekyll-archives` | Creates `/categories/<name>/` and `/tags/<name>/` |

Other data:

- `_data/nav.yml` - order of the menu and of the footer links
- `_data/locales/en.yml` - labels and the short headings of the pages. `title` in a page's front matter is
  the longer title for search engines
- `_data/authors.yml` - `robert`, with name, link and picture
- `_data/share.yml` - share links below a post

## 5. How a page is built

| Address | File | Layout |
|---|---|---|
| `/` | `index.html` | `home` |
| `/posts/...` | `_posts/*.md` | `post` |
| `/about/`, `/blogroll/`, `/contact/`, legal pages | `_tabs/*.md` | `page` |
| `/categories/`, `/tags/`, `/archives/` | `_tabs/*.md` | `categories`, `tags`, `archives` |
| `/categories/<name>/`, `/tags/<name>/` | made by `jekyll-archives` | `category`, `tag` |

All of them end in `_layouts/default.html` with `head`, `header`, `footer` and the search dialog.

`_includes/refactor-content.html` turns the Markdown output into the HTML of a post: header bar and copy
button on code blocks, scroll boxes around tables, links on headings, picture sizes. It comes from Chirpy,
like a few smaller includes. [THIRD-PARTY-NOTICES.md](../THIRD-PARTY-NOTICES.md) lists them.

**This HTML is a contract.** The editor's site preview builds the same HTML in the browser and fills the
places named at the top of `_layouts/post.html`. Change both sides together, then open a draft in the editor.

## 6. Design

- `assets/css/site.css` - everything visible. The colours are variables at the top, one block for light and
  one for dark. A new colour goes into both blocks
- `assets/css/code.css` - code blocks, CSV and log colours, checked for a contrast of 4.5:1

The look is shared with igel-mcp.com and magasi-consulting.ch: colours, fonts, header, position of the logo,
height of the blue area. The rules and a script that checks for differences are in Robert's private
`website-design` skill. Change a shared part on all sites or not at all.

Light or dark is the attribute `data-mode` on `<html>`. A one-line script in `_includes/head.html` sets it
before the page is drawn, the visitor's choice is stored in the browser as `theme`.

## 7. What the script does

`assets/js/site.js`, no libraries: light and dark, menu on phones, category filter on the home page, contents
list of a post, copy buttons, large view of pictures, search, back to top, colours for PowerShell, CSV and
log blocks.

- **Search** loads `assets/js/data/search.json` when it is opened. Jekyll writes that file from all posts
- **CSV and log blocks**: use ` ```plaintext ` plus `{: file="name.csv" }` or `{: file="name.log" }`. The
  file name switches the colours on, Rouge has no lexer for them
- **PowerShell**: highlight.js is loaded only on pages with a PowerShell block, the condition is in
  `_includes/head.html`

## 8. Comments, analytics, contact form

**Giscus** (`_includes/comments/giscus.html`) uses the discussion category *Announcements* and creates the
discussion with the first comment. The file also passes a change between light and dark on to the comment box.
Delete the discussion on GitHub to start over.

**GoatCounter** is loaded only in the production build, the site id is in `_config.yml`. Numbers:
[robertmagasi.goatcounter.com](https://robertmagasi.goatcounter.com).

**Contact form** (`_tabs/contact.md`): a script on the page sends the form to Formspree and shows the result
without leaving the page. A hidden field catches simple bots.

A new outside service needs a look at the [privacy page](../_tabs/privacy-policy.md) first, it names all of them.

## 9. Search engines

- Titles, descriptions and the preview picture: `_includes/head.html` with `jekyll-seo-tag`
- Tag pages are `noindex`, most of them hold one or two posts. `_plugins/sitemap-exclude-tag-archives.rb`
  keeps them out of the sitemap. Category pages are indexed
- `/editor/` is `noindex` and not in the sitemap. It is not blocked in `robots.txt` on purpose, a crawler
  that may not open the page never sees the `noindex`
- The key file for IndexNow is `d3d07fc2675393a4c9805edc4eaccf2c.txt`. It has to be public

## 10. GitHub Actions

| Workflow | Starts | What it does |
|---|---|---|
| `pages-deploy.yml`, Build and Deploy | push to `main` | Makes the smaller post pictures, builds, checks internal links and pictures with htmlproofer, publishes. A broken internal link stops the deploy |
| `preview-draft.yml`, Preview draft branch | push to another branch | Same build, the site is attached to the run as a zip file |
| `link-check.yml`, External link check | Mondays | Checks links to other sites too. It changes nothing, a failed run only sends a mail |
| `indexnow.yml`, IndexNow | after a deploy | Tells Bing and others which posts changed |

`pages-deploy.yml` needs `fetch-depth: 0`, the "Updated" date comes from the git history.

Changes to `README.md` alone do not start a deploy. Dependabot opens at most two pull requests a month, one for
the actions and one for the gems. Before merging the gems, compare a build with the old and the new versions.

## 11. The post editor

`editor/index.html`, one file without a build step, live at [`/editor/`](https://robertmagasi.com/editor/).
The file in this repo is the only source.

- Fields for the front matter, Markdown editor, list of posts and drafts from GitHub
- Two previews: the real blog page filled with the draft, or a simple one
- Unsaved work is kept in the browser, one copy for each post
- Saves with the GitHub API, one commit per file. It can upload pictures as well
- Its libraries come from CDNs with fixed versions and integrity hashes, because the page works with a token
  that can write to the repo

### Sign-in

The editor signs in through the GitHub App **RM Post Editor** (client id `Iv23liI9Pm1h68n6vsbu`, public). It is
installed on this repo only, may read and write contents, and can be used by this account only.

1. The editor asks GitHub for a code and shows it
2. You enter the code at `github.com/login/device`
3. The editor receives a token for about 8 hours and one to renew it for about 6 months. Both stay in the
   browser (`rm_access_token`, `rm_refresh_token`)

Signing out clears the browser. To withdraw the access completely, use GitHub, *Settings, Applications*. A
personal access token still works as a fallback under *Legacy PAT*.

### Cloudflare Worker

GitHub does not allow browsers to call its sign-in addresses directly (no CORS headers). The Worker
`rm-gh-auth.robert-magasi.workers.dev` passes the two calls on, `/device/code` and `/access_token`, and adds
the headers. It stores nothing and holds no secret. Its address is set in `AUTH` in the editor file. The code of
the Worker is in the Cloudflare dashboard, not in this repo.

## 12. Problems and fixes

| Problem | Reason and fix |
|---|---|
| A new post does not show up | Its `date` is later than the build, or the editor destination was *Drafts* |
| The deploy fails in "Test site" | A link or a picture inside the site does not exist, the log names the page. Links to drafts count too |
| htmlproofer reports success after 0.05 seconds | It has checked nothing. Set `LANG=C.UTF-8` |
| "Updated" dates are missing | `fetch-depth: 0` was removed from the workflow |
| A page still looks old after a deploy | Browser cache, up to 10 minutes. The style and script addresses of the blog change with every build, the page itself does not |
| Liquid in a comment breaks the build | Jekyll runs Liquid inside HTML comments as well. Use `{% comment %}` instead |
| The editor preview looks different from the site | `refactor-content.html` or `post.html` was changed without the editor, see [section 5](#5-how-a-page-is-built) |
| Sign-in to the editor fails | Check [githubstatus.com](https://www.githubstatus.com) first, then open the address of the Worker, it answers with `ok: true` |
| The domain stops working | `CNAME` has to stay in the repo root. In the Pages settings the source has to be *GitHub Actions* |

## 13. Undo the redesign

```bash
git revert -m 1 d848a69
```

This brings back the Chirpy version of 22 December 2026. Later commits that touch the same files, such as the shared
header and the new post pictures, have to be reverted first.
