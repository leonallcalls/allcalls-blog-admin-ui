# AllCalls Article Studio

[Open the static demo](https://leonallcalls.github.io/allcalls-blog-admin-ui/)

A browser-only editorial sandbox. Use sample content. Drafts and selected files stay in the current browser profile. Other apps on the same origin share browser storage, so keep confidential material out of the demo. Images linked by URL are requested from their host.

1. Open one of the 39 sample articles or choose **+ Article**.
2. Edit a headline, body or cover. Switch between **Write** and **Preview** with Command or Control + Enter. Use the desktop, tablet and phone icons in **Preview** to check different widths. **Browse all articles** returns to the Studio library in Preview. Exported HTML retains the public archive link.
3. Use the initials in the top right to try the editor and admin roles. Submit a draft, switch back to admin on the same device and review it.
4. Save an HTML proof. No changes go to a server. The demo has no login, shared queue, email delivery or publishing privileges.

Serve the root over HTTP on localhost or HTTPS on GitHub Pages. No install or build is needed. Relative paths support deployment under a project prefix. The browser embeds the article’s local images in the exported HTML on demand.

## Search and sharing

Open **Search & Social** to preview a search snippet and link card. Clear overrides to follow the article again. Social text follows search text unless customized. These previews are illustrative. Under **Customize social card**, choose **Upload** to try a local JPEG, PNG or WebP up to 5 MB, or **Link** for a public HTTPS image. Local uploads stay in this browser and are omitted from social tags. Choose **Use cover** to reset. Bundled covers use the demo host on GitHub Pages.

In **Preview**, choose **Standard** or **Editorial**. Changing templates saves a draft and clears approval. Both use the same article content and the same metadata. To add a platform tag, edit the tags in `articleHead` in studio.js and regenerate the HTML. Existing exports stay unchanged. Proofs carry noindex. Approved HTML includes the canonical article URL, Open Graph, X card and BlogPosting JSON-LD.

## Workspace

Use the account initials to move the toolbar to the top, right, bottom or left. Sidebars collapse to icons on small screens. The menu arrow beside the logo (below it when compact) switches between icons and full labels, including on smaller screens. The browser remembers your preferred placement. Log out exits the simulated session in this tab. It preserves local drafts. Save downloads the current Press article as an HTML proof or approved HTML.
