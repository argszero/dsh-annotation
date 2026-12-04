# @argszero/dsh-annotation

Mark something the model just wrote, say one sentence about it, and send the whole batch as a single message.

## Why

Pointing at a paragraph normally costs a message. Ten paragraphs cost ten messages, and each one makes the model re-read everything before it. Annotation turns "this part" into part of one message: ten marks, ten sentences, one turn.

## What it does

**In a reply.** Select text in the conversation. The selected words and 32 characters on each side are recorded the moment you let go, so losing the selection afterwards costs nothing. A card appears beside the reply; write a sentence, press add, and the mark joins the queue.

**Send.** A small badge beside the composer shows how many marks are waiting. Pressing send composes them into one message: the position, then the quoted words, then your sentence. Only marks that carry a sentence are sent, and the queue is cleared only after the Host accepted the message.

**Find them again.** A mark is stored as the words plus their surroundings, never as a DOM position, because the conversation rebuilds its nodes on every update. When a quote cannot be found any more, the annotation is kept and labelled rather than quietly moved somewhere else.

Marks are drawn with `CSS.highlights`, which colours a text range without touching the element tree. A browser without that API draws no marks and everything else still works.

## What this version does not do yet

The file side — boxing a region on a page of a PDF or a slide deck, selecting lines in a text file — is designed and has its data model here (`region.ts`, `lines.ts`, and the `region` / `lines` anchors in `compose.ts`), but no surface creates those annotations yet. Chat selection is the whole of it for now.

## Install

```sh
dsh plugin --profile <name> add github:argszero/dsh-annotation#v0.1.0
```

The package ships built `lib/` artifacts and has no install hook, so pnpm needs no build allowance. It requires DSH `>=0.2.2-rc.0 <0.2.3 || >=0.2.3-alpha.0 <0.3.0`; the two segments exist because a prerelease range admits only the releases it names explicitly.

Then restart the profile. The browser half is discovered through the package's `dsh.client` declaration.

## What it does not do

- It writes nothing into the session log. Annotations are a draft, kept in this browser per session; sending them is what reaches the model.
- It does not overlay the built-in preview. The right panel offers no position above another tab, so a file-side view would have to render its own page.
- It does not rename or take over any existing renderer.

## Licence

MIT
