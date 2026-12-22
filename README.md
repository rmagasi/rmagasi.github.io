# EUC Insights - robertmagasi.com

Personal technical blog by **Robert Magasi** - Senior EUC & Workplace Consultant.
Real-world Citrix, AVD, and EUC knowledge from 15+ years in IT.

## Stack

| Layer | Choice |
|-------|--------|
| Hosting | GitHub Pages (deployed via GitHub Actions) |
| Generator | Jekyll 4.x |
| Theme | None. Own layouts, plain CSS and one script, no libraries (since the redesign of December 2026) |
| Comments | [Giscus](https://giscus.app) (GitHub Discussions-backed) |
| Analytics | [GoatCounter](https://www.goatcounter.com/) (cookieless) |
| Editor | Custom single-file HTML editor (`editor/index.html`, live at `/editor/`) |

## Publishing workflow

1. **Draft** a post via the custom post editor - produces a `.md` file under `_drafts/` or `_posts/` using the front matter template.
2. **Generate the OG image** with `scripts/generate_og.py` (from the `euc-insights-blog` skill) and save to `assets/img/posts/og-<slug>.png`.
3. **Publish** via the editor's Publish button. The editor pushes `.md` files directly to the repo via the GitHub Contents API.
4. **Commit image assets manually** - the editor only handles markdown. Run:
   ```bash
   git add assets/img/posts/og-<slug>.png
   git commit -m "add post: <title>"
   git push
   ```
5. **GitHub Actions** (`.github/workflows/pages-deploy.yml`) builds with Jekyll, runs htmlproofer, and deploys to Pages.

## Local development

```bash
bundle install
bundle exec jekyll serve
```

Site will be available at http://localhost:4000.

## Repo layout

```
_posts/          Published posts (YYYY-MM-DD-slug.md)
_drafts/         Draft posts and post template
_tabs/           Pages (About, Blogroll, Contact, legal pages)
_layouts/        home, post, page, categories, tags, archives, category, tag
_includes/       head, header, footer, sidebar (left column), post-item (row in a post list), comments
_data/nav.yml    Order of the menu and the footer links, labels in _data/locales/en.yml
assets/css/      site.css (design, light and dark), code.css (code colours)
assets/js/       site.js (light/dark, filter, contents, search, copy, picture viewer)
assets/fonts/    Inter and JetBrains Mono, self-hosted
assets/img/      Avatar, OG images, favicons, post screenshots
assets/scripts/  Downloadable scripts referenced in posts
editor/          Post editor
redirects/       Old URLs that forward to the current ones
```

## Key conventions

- **Author** is always `robert` (see `_data/authors.yml`)
- **Categories** are title-cased, the first one is the topic shown as a badge and as a filter. **Tags** are lowercase-hyphenated
- **OG images** are 1200x630 (generated at 2x)
- **Colours** are variables at the top of `site.css`. A new colour goes into both blocks, light and dark
- **HTML inside a post** comes from `_includes/refactor-content.html`. The editor's site preview rebuilds the same HTML in the browser and fills the hooks listed at the top of `_layouts/post.html`. Change both sides together
- **Code colours** are checked for 4.5:1 contrast on `--code-bg`

## License

Post content © Robert Magasi. Code snippets unless otherwise noted are MIT-licensed.
Third-party parts are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
