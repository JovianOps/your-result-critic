---
name: web-quality
description: Quality rules for websites, web apps, dashboards and tools, with a list of overused AI looks and phrases to avoid. Load before designing, building or reviewing anything with a web interface.
---

# Website and app quality

## The rule above all rules

Every visual choice needs a reason that comes from this subject. If the same choice would suit a bank, a bakery and a game studio equally well, it isn't a choice, it's a default. When you remove a cliché, don't slide to the next most common one: go back to the subject and find something true about it.

Anything the user asks for is allowed, even if it is on the list below.

## Start from the subject

Before writing code, settle these in a few lines:

- **One idea** the whole thing hangs on, taken from the subject's own world: its objects, places, materials, words, habits.
- **One memorable thing** a visitor would describe to a friend. Spend the effort there and keep the rest calm.
- **Type:** faces chosen for the subject, with clear jobs. Set a size scale with real contrast between levels.
- **Color:** a small palette with a source you can name. One color does the shouting.
- **Layout:** the shape follows the content. A schedule, a catalog and a story shouldn't share a skeleton.

## Overused looks

- Purple-to-blue or purple-to-pink gradients, glowing blobs, gradient text
- Centered headline, one gray sentence, two buttons, then three equal cards with icons
- A small pill badge above the headline, or a tiny capital-letter label above every section
- Everything in the same rounded card with the same soft shadow; cards inside cards
- Cards with one thick colored edge
- Cream background, elegant serif and a rust accent; or near-black with one neon accent
- Frosted glass panels everywhere
- Emoji used as icons, or a random icon beside every heading
- Inter, Roboto or a system font picked only because it was there
- 01 / 02 / 03 numbers on things that have no order
- Every section fading up on scroll; every card lifting on hover
- Unchanged component-library styling
- A row of big numbers, logos or quotes that nobody supplied

## Overused words

- "Elevate", "unleash", "seamless", "effortless", "supercharge", "transform your", "next-level", "cutting-edge", "reimagined"
- "Not just X, but Y", "Where X meets Y", "X. Y. Z." three-beat slogans
- "Get started" and "Learn more" when the button could say what happens
- Headings that praise the product without saying what it does

Write like a person who knows this subject. Say specific things. Buttons name their action, and errors say what happened and what to do next.

## It has to work

- Every button, link and field does something real. No dead controls.
- Loading, empty, error and success states all exist, along with very long and very short content.
- Works at 360 px wide with no sideways scrolling, and uses the space well on a wide screen.
- Works by keyboard with a visible focus ring. Text contrast is at least 4.5 to 1. Form fields have labels, and images have alt text.
- Motion explains something, stays quick, and switches off for people who prefer reduced motion.
- No console errors. Refreshing doesn't lose the user's work when it matters.
- User input is never placed into the page as raw HTML, and secret keys never sit in browser code.

## Quick self-test

1. Hide the name and logo. Can you still tell what it is for?
2. Squint at a screenshot. Is the most important thing the first thing you see?
3. Point at any element. Can you say why it looks that way without "it looks clean"?
4. Remove one decoration. If nothing is lost, leave it out.
