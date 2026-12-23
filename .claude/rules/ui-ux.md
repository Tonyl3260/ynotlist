---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.css"
---

# UI/UX rules

Apply these when building or editing UI. Keep the existing branding, features, and data logic. Only change what the task touches.

## When to animate
- Only add motion that gives feedback, shows a relationship, or directs attention.
- **Frequency of use:** the more often an action happens, the less it animates. Many times a day or keyboard-triggered: little or none. Occasional: standard. Rare or first-time: can be expressive.

## Timing and easing
- **Timing:** 100 to 150ms for presses and hovers, 150 to 250ms for menus and icons, 250 to 350ms for modals and sheets. Exits are faster than entrances.
- **Slow in, slow out:** never use linear for movement. Ease-out for entering, ease-in-out for moving across the screen, springs for anything dragged.
- **Interruptible motion:** animations can be reversed or redirected midway from their current position. Never block input while one runs.

## Feedback
- **Pulse to confirm:** on real success, pulse the tapped element once, scale 1 to 1.05 to 1 over about 200ms. Never on failure.
- **Anticipation:** buttons press in slightly (scale about 0.97) before the action fires. Never delay the action for it.
- **Squash and stretch:** subtle, under 5%, on playful or draggable elements only. Never distort text.
- **Follow-through:** let springs settle with a small overshoot on drags, sheets, and toggles. No repeated bouncing.
- **Exaggeration:** save it for rare, meaningful moments such as finishing a big task.
- **Secondary action:** one small supporting motion at most, and it must not compete with the main one.

## Transitions
- **Origin awareness:** popovers, menus, and tooltips grow from their trigger. Set transform-origin to match.
- **Expand the same element:** a card that opens into a detail view grows into it with a shared layout transition, and reverses on close.
- **Crossfade icons with blur:** swap icon states with a crossfade, about 4px of blur, and slight scale over 150 to 200ms. No layout shift.
- **Reveal with masks:** use clip-path or gradient masks on key images and headings, sparingly. Never delay needed content.
- **Staggering:** offset related items by 30 to 50ms, 300ms total at most.
- **Arcs:** items that travel a long way, such as flying to a cart, follow a slight curve. Short UI moves stay straight.
- **Rubber banding:** draggable sheets and carousels resist more past their limit, then spring back. Leave native page scroll alone.
- **Solid drawing:** keep depth consistent. Shadows, layers, and scale share one light direction and one elevation scale.

## Component patterns
Use a pattern only where the app already has, or the task calls for, that component. Do not add features just to use one.
- **Dark mode wipe:** reveal the new theme with a clip-path circle growing from the toggle over 300 to 400ms. Use the View Transitions API, and switch instantly where it is unsupported.
- **Number odometer:** roll only the digits that changed on key totals, prices, and counts. Use tabular numerals so width stays fixed, and give screen readers just the final value.
- **Text decode:** scramble into the final text once, under 600ms, on a rare hero or reveal moment. Never on body text, buttons, or data. Reserve the space and expose the real text to screen readers.
- **Drag lift:** a picked-up item scales to about 1.03 with a deeper shadow, neighbors slide to open a gap, and it springs into place on drop. Provide a keyboard way to reorder.
- **Avatar fan-out:** overlapping avatars spread apart on hover, focus, or tap to show each person. Collapse extras into "+N".
- **Toast stack:** newest in front, older ones scaled down behind it, three visible at most. Expand on hover or tap, pause timers while expanded, allow swipe to dismiss, and announce through a live region.
- **Swipe actions:** row actions follow the finger and commit past a clear threshold, otherwise spring back. Always offer the same action through a visible button or menu, and do not block vertical scroll.
- **Checkmark draw:** draw the check with stroke-dashoffset over 200 to 300ms after real success. Use this or the confirm pulse as the main signal, not both at full strength.
- **Carousel depth:** the center item is full size, neighbors scale to about 0.9 and dim slightly. Use scroll snap and keep part of the next item visible.
- **Delete collapse:** fade the item out, then close the gap over about 200ms so the list slides up. Offer Undo where possible, restore the item if the delete fails, and move focus to the next item.

## Layout and decisions
- **Stage the focus:** one clear primary action per screen. Dim the background behind modals.
- **Von Restorff effect:** make only the most important item stand out. If everything is highlighted, nothing is. Don't rely on color alone.
- **Fitts's law:** touch targets at least 44x44px with 8px between them. Primary actions within thumb reach on mobile.
- **Hick's law:** limit choices shown at once. Group options, use smart defaults, put advanced options behind "More", split long forms into steps.
- **Doherty threshold:** visible feedback within 400ms. Use optimistic updates with rollback, skeletons, and prefetching.
- **Peak-end rule:** put the most polish into the key moment of a flow and its ending. Finish with a clear success state and next step, never a dead end.

- **Fewer alignment lines:** line content up on as few shared edges as possible. Do not mix centered and left-aligned text in one block.
- **Highlights stick out:** hover and selected backgrounds extend past the content (padding plus matching negative margin), so the text stays aligned with everything around it.
- **Buttons on one line:** button labels never wrap. Shorten the label or stack the buttons.
- **Nothing scrolls sideways:** no horizontal page scroll at any width from 320px up. Only deliberate carousels, tables, and code blocks scroll inside their own container.
- **Full screens in svh:** use 100svh, not 100vh, so mobile browser bars don't cover content.

- **Main button same spot:** keep the primary action in the same position across screens and across every step of a flow.
- **Separate destructive actions:** keep delete and similar actions away from common ones and styled differently. Offer Undo when it can be reversed, and confirm by naming the item when it can't.
- **Preserve scroll position:** going back, closing a detail view, or refreshing data returns the user to the same spot, with filters and tabs intact.
- **Readable line length:** cap body text at about 65 characters per line (max-width: 65ch).

## Forms and states
- **Labels above inputs:** every input has a visible label above it. Placeholders are only for examples, never the label.
- **Errors explain the fix:** say what went wrong and how to fix it, next to the field, and keep what the user typed. Never show raw error codes alone.
- **Explain disabled buttons:** show the reason in visible text nearby ("Add a title to continue"), not only in a tooltip. For forms, prefer leaving submit enabled and showing errors on click.
- **Show progress:** use step counts for multi-step flows and a real percentage for uploads and long tasks when it is known. Never fake a percentage.
- **Selected states:** make the current tab, filter, or item obvious with more than color, such as weight, a check, or a fill. Set aria-current, aria-selected, or aria-pressed to match.
- **Empty states teach:** say what belongs here, why it's useful, and give one button to start. Treat "no results" separately and offer to clear filters.

## Color and type
- **All shades the same hue:** build each color scale from one hue, changing lightness and saturation. Tint the grays consistently too.
- **Tint shadows on color:** on colored backgrounds, use a darker shade of that background for shadows, not gray or black.
- **Eased gradients:** add in-between stops so fades to transparent have no hard edge or banding.
- **Fade overlaps as a group:** put opacity on the parent, not on each overlapping child, so the overlaps don't show through.
- **No thin small text:** weight 400 or more below 18px. Body text at least 16px, and contrast at least 4.5:1.
- **Slashed zeros in code:** use font-variant-numeric: slashed-zero for code, IDs, and serial numbers, if the font supports it.
- **Hang the quote marks:** on pull quotes, hang the opening mark outside the text edge so the words align.
- **Urgency in words:** say it in text ("Due today", "Payment failed"), with color only as support. Never invent urgency or scarcity.

## Sharing
- **Meta tags and preview image:** every public page has a unique title, description, and Open Graph and Twitter tags with a 1200x630 image. Use the Next.js metadata API where available. Keep private user data out of previews.

## Implementation
- **Use my design system:** use the project's existing tokens, components, and animation library before creating anything new. No hardcoded colors, spacing, or font sizes when a token exists. If there is no animation library, use CSS first and add Motion only when CSS can't do it.
- **Frame rate:** aim for 60fps. Simplify or remove any animation that can drop below 24fps on a mid-range phone.
- Keep durations, easings, and springs in one shared file.
- Animate transform, opacity, and clip-path where possible. Keep blur small and brief. To close gaps in lists, prefer layout (FLIP) animations over animating height.
- Under prefers-reduced-motion, replace movement with simple fades.
- **Keep the focus ring:** never remove an outline without a clear :focus-visible replacement. Keep keyboard navigation and screen reader labels working.
- Do not start the emulator, launch the app, or run test scripts. After the edits, stop and say what command to run and what to test manually.
