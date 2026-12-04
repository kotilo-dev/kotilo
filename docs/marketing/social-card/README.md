# Social preview card

`card.html` is the social preview for Kotilo Desktop in the kotilo.dev "Moss" identity. `pane.png` and
`card.png` are crops of the demo video at 16 s (the gateway pane and its permission card, before the pointer
reaches them); `kotilo.svg` is the site logo.

Render with Playwright (any static server in this folder; the font loads from kotilo.dev):

| Output | URL | Viewport | Goes to |
|---|---|---|---|
| `og-desktop.jpg` | `card.html?w=1200&h=630` | 1200×630 | kotilo-site `assets/img/og-desktop.jpg` (og:image of `/` and `/desktop/`); screenshot `#card`, then `ffmpeg -i og.png -q:v 3 og-desktop.jpg` |
| `github-social-preview.png` | `card.html?w=1280&h=640` | 1280×640 | GitHub repo Settings → General → Social preview (upload by hand; no API) |
