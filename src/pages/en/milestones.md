---
layout: ../../layouts/AboutLayout.astro
title: "Blog Milestones"
description: "One essay from 2021 has been with me through a change of frameworks, a second language and a new home page."
---

One essay here dates back to 2021. It's two years older than the site itself. I've changed frameworks and added a second language since then, and that essay has come along for every move.

```mermaid
flowchart TB
accDescr: In 2023 the blog started on Hexo. In 2024 it moved to Astro and gained comments. In 2025 English posts arrived. In 2026 Anthropic's illustrations and typography inspired a redesign.
    start["`**2023 · A first home**
    Hexo and GitHub Pages`"]:::milestone
    rebuild["`**2024 · Moving day**
    A move to Astro and room for replies`"]:::milestone
    bilingual["`**2025 · Two languages**
    A second way to read the same post`"]:::milestone
    reading["`**2026 · Reading**
    A redesign inspired by Anthropic`"]:::milestone
    start --- rebuild --- bilingual --- reading
```

---

## What came along for the move

With Hexo, starting a post meant opening a new Markdown file. By 2024, I was spending whole afternoons hunting for plugins to make small changes. I decided to try Astro.

The writing was the easiest part to move. I copied the files over, and there it all was. Smaller questions took longer. How do you make a diagram as comfortable to read at night as the paragraph above it?

That April I added comments. There was finally space after the last sentence for someone else to write back.

## Reading in another language

In October 2025, I started writing English versions of some posts. Translating a sentence that read perfectly well in Chinese could make me notice a step I'd skipped. Back to the original I'd go.

That's why I care about the little language switch at the top of the page. If you're halfway through a post and want to compare the two versions, you should land on the same piece.

## Back to the home page

In 2026, I redesigned the blog with Anthropic's visual style in mind. What caught my eye first was the loose linework in the illustrations. It reminded me of doodles in the margins of a book. I wanted this place to feel just as informal, with room for notes on tools and for questions that linger after I finish a book.

That's how the little bird flying out of a notebook found its way onto the home page. I kept the blue and orange, chose a serif face for headings in both languages, and gave paragraphs more room. On a phone, the contents button slips out of sight as you read.

While rearranging the home page, I put [Why I Started Blogging](/en/posts/why-i-started-blogging/) first under "Start here." That's the essay from 2021.

Newer posts will keep pushing older ones down the page. I'd like someone visiting for the first time to have a chance to start with that old essay.

---

Built with [Astro](https://astro.build/) and [AstroPaper](https://github.com/satnaing/astro-paper). My thanks to the people behind [Tailwind CSS](https://tailwindcss.com/), [Pagefind](https://pagefind.app/) and [Twikoo](https://twikoo.js.org/).
