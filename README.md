# @argszero/dsh-annotation

Mark something the model just wrote — or something in a file — say one sentence about it, and send the whole batch as a single message.

## Why

Pointing at a paragraph normally costs a message. Ten paragraphs cost ten messages, and each one makes the model re-read everything before it. Annotation turns "this part" into part of one message: ten marks, ten sentences, one turn.

## What it does

**In a reply.** Select text in the conversation. The selected words and 32 characters on each side are recorded the moment you let go, so losing the selection afterwards costs nothing. A card appears beside the reply; write a sentence, press add, and the mark joins the queue.

**In a file.** The same gesture works in the right panel, where a mark records what the file itself can say about the spot:

| File | What you do | What the mark records |
| --- | --- | --- |
| Text, log, source, Markdown, HTML | Select lines | Path, line numbers, and the lines themselves |
| CSV, TSV | Drag across cells | Path, `B4:F20`, and the values in those cells |
| Image | Drag a box | Path and the box as a percentage of the image |
| PDF | Turn to a page, drag a box | Path, page, the box as a percentage of the page, and the words inside it |
| DOC, DOCX, PPT, PPTX, XLS, XLSX | Same as PDF | Same as PDF, read from the converted page |

A box is stored as `xywh=percent:l,t,w,h` — the notation the W3C Web Annotation data model already uses — so the same box still points at the same place after a zoom, a window resize, or on another machine.

**What is in the box is worth more than the box.** When a box is drawn on a page, the text layer under it is read and the words that fall entirely inside are written into the message. On a spreadsheet that also means the cell range, so the model sees `Sheet1!B4:F20` and the values rather than a rectangle. A box over an image carries no words and that is fine: the position alone still says which part.

**Send.** A small badge beside the composer shows how many marks are waiting — conversation and file marks count together. Pressing send composes them into one message: the position, then what is there, then your sentence. Only marks that carry a sentence are sent, and the queue is cleared only after the Host accepted the message.

**Find them again.** A mark is stored as words plus their surroundings (in a reply) or as a path plus lines, cells, or a box (in a file), never as a DOM position, because the conversation rebuilds its nodes on every update. Clicking a queued mark reopens the file and lands on that line, that page, or that file again. When a quote cannot be found any more, the annotation is kept and labelled rather than quietly moved somewhere else.

Marks in a reply are drawn with `CSS.highlights`, which colours a text range without touching the element tree. A browser without that API draws no marks and everything else still works.

## Where pages come from

PDF pages are parsed in a Worker this plugin owns; there is no main-thread fallback, because parsing a large document on the main thread freezes the panel. The worker source, the character maps, the standard fonts, and the image decoders travel inside the bundle, gzipped and base64'd, so a scanned Chinese page renders without the panel reaching the network.

DOC/DOCX/PPT/PPTX/XLS/XLSX pages come from the Host: `officeKit.render` converts the file to PDF in the background, and the same page surface draws the result. When that conversion is unavailable the file keeps the product's own preview and the other file types are unaffected.

## Install

```sh
dsh plugin --profile <name> add github:argszero/dsh-annotation#v0.2.0
```

The package ships built `lib/` artifacts and has no install hook, so pnpm needs no build allowance. It requires DSH `>=0.2.2-rc.0 <0.2.3 || >=0.2.3-alpha.0 <0.3.0`; the two segments exist because a prerelease range admits only the releases it names explicitly.

Then restart the profile. The browser half is discovered through the package's `dsh.client` declaration.

## What it does not do

- It writes nothing into the session log. Annotations are a draft, kept in this browser per session; sending them is what reaches the model.
- It does not overlay the built-in preview: the right panel offers no position above another tab, so the file side renders its own page and colours the text it already draws.
- It does not rename or take over any existing renderer. Markdown and HTML are offered as a second choice in the viewer menu rather than replacing the product's rendering.

## Licence

MIT
