# Noah's Crew (`noahs-crew.org`)

Remembering Noah. Supporting families. Raising awareness.

Official website codebase for **Noah's Crew**, a community built from love to honor Noah's memory, support families affected by stillbirth, raise awareness, and connect people near and far through **Signs of Noah** (whales, teddy bears, cardinals, rainbows, and foxes).

## Features

- **Signs of Noah Live Community Map**: Interactive Google Map displaying Noah's Crew-approved community sightings with filtering across all five signs and approximate city/region pin placement.
- **Share a Sign of Noah**: Guided submission form supporting approximate map pinning, optional resized photo sharing, contributor consent, and Google Sign-In.
- **Crew Review Portal**: Built-in moderation drawer allowing verified Noah's Crew organizers to review, approve, decline, or remove submitted sightings and read private community inquiries.
- **Noah's Story, Support & Resources, Stillbirth Awareness, and Get Involved**: Editorial sections designed to grow with the family's words, photographs, vetted support organizations, and awareness initiatives.

## Swapping in Official Assets & Content

- **Noah Bear Logo**: Replace `public/images/noah-bear-emblem.jpg` with the official Noah Bear logo artwork.
- **Hero & Story Artwork / Photos**: Replace or add images in `public/images/` (`ocean-dawn-hero.jpg`, `signs-of-noah.jpg`) and update copy in `src/App.tsx` and `src/types.ts`.
- **Official Contact Email**: Add your confirmed `noahs-crew.org` email address in `src/components/ContactSection.tsx`.

## Local Development

```bash
bun install
bun run dev
```

Create a local `.env` file (excluded from git) with your restricted Google Maps client key:

```env
VITE_GOOGLE_MAPS_API_KEY=your_client_key
VITE_GOOGLE_MAPS_MAP_ID=DEMO_MAP_ID
```

To build and serve production output locally:

```bash
bun run build
npm start
```
