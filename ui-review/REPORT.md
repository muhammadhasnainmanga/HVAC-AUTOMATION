# Public UI polish review

## Changes

- Header: continuous desktop link hit areas, moving active underline, focus and press feedback, and mobile menu entrance.
- Hero: balanced home headline, blue gradient interpolation, softly masked grid, tabular stats and a short headline entrance. Inner heroes use the same gradient finish.
- Cards and logos: consistent blue hairline borders, aligned card rows, restrained hover lift and optical logo containment.
- FAQs: animated plus and minus indicator, height transition where supported, and visible keyboard focus.
- About and projects: sticky facts column, consistent coverage spacing and tabular figures.
- Contact: field grouping, focus treatment, checkbox color and submit feedback. Existing form validation and submission remain in place.
- Footer and WhatsApp: larger footer link targets, compact popover transitions, keyboard dismissal and mobile safe area spacing.
- Scrolling: Lenis runs at 0.4 seconds on public pages. Touch and reduced-motion users retain native scrolling. Anchor offsets account for the header, and compact menus and WhatsApp cards pause background scrolling.

## Review

Before and after screenshots cover home, about, services, projects, products, contact and chiller detail at 1440 and 390 pixels. Additional screenshots show an open FAQ and the form. Browser checks covered horizontal overflow, FAQ opening, mobile menu dismissal, form validation and WhatsApp dismissal.

Text, links, routes, page structure and content source files were left unchanged for this polish pass. The headline entrance uses existing heading elements to preserve the requested element count. No new imagery or fonts were introduced.
