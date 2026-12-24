# App Store listing

Text and answers for version 1.0, ready to paste into App Store Connect. The
steps at Apple are in [native/README.md](../../native/README.md). Checked against
Apple's pages on December 23, 2026. **Decide** marks what only the owner can
answer.

## App information

| Field | Value |
|---|---|
| Name (30 at most) | Rainbow Attic |
| Subtitle (30 at most) | Draw, color and make magic |
| Bundle ID | `net.saturnhq.artstudio` (permanent) |
| Primary language | English (U.S.) |
| Category | Education; second category Graphics & Design |
| Made for Kids | Yes, **5 and under**. It cannot be changed once the app is approved |
| Price | Free, no in-app purchases |
| Privacy policy URL | https://magic-art-studio.web.app/privacy |
| Support URL | https://magic-art-studio.web.app/support |
| Marketing URL | https://magic-art-studio.web.app |
| Copyright | **Decide**: the year and your legal name |

App Store Connect accepted the name on December 24, 2026. "Magic Art Studio", the
first choice, was taken. The US trademark register had no "Rainbow Attic" that day;
other countries have not been searched, and this was not a lawyer's search.

Both URLs must show the new pages before the review, so the website has to be
deployed first.

## Text

### Promotional text (170 at most)

A calm place to draw, color and play with stickers. Works without internet, and has no ads, no accounts and nothing to buy.

### Description (4,000 at most)

Rainbow Attic is a calm drawing studio for young children. Open it and draw. There is nothing to sign up for, nothing to buy, and no ads.

MADE FOR SMALL HANDS
• Big, friendly tools: paintbrush, crayon, fill, shapes, stickers and eraser
• Magic brushes that paint rainbows, sparkles, glowing lines and kaleidoscopes
• A magic mirror that copies every line to the other side
• Mix two paints to discover a new color
• Drawing ideas that can be read aloud

COLOR AND CREATE
• 35 coloring pages: animals, space, fantasy, vehicles, food and more
• Stickers you can move, turn and resize after placing them
• Art books to keep each child's pictures apart

DRAWINGS THAT STAY
• The picture on the desk is saved while your child draws, and is there next time
• My art keeps finished drawings on your device
• Deleted drawings can be brought back for up to 30 days

ROOM TO GROW
Switch to Studio for pencil, marker, watercolor, calligraphy, text, layers and zoom. Apple Pencil draws thicker and thinner lines as you press.

FOR PARENTS
• Works fully offline: the app makes no internet connections
• No accounts, ads, analytics or tracking
• Sharing, adding a photo and the grown-ups corner ask a multiplication question first
• Drawings stay on your device, and are included in your own device backup

For iPhone, iPad and iPhone Duo.

### Keywords (100 at most)

```text
drawing,coloring,paint,doodle,sketch,crayon,sticker,kids,preschool,toddler,offline,art,studio,book
```

### What's new

The first release.

## Privacy, age and legal answers

| Question | Answer | Why |
|---|---|---|
| App Privacy | **Data Not Collected** | Everything is processed on the device. The app makes no requests |
| Tracking | No | |
| Encryption | None that needs papers | `ITSAppUsesNonExemptEncryption` is already `NO` in the build |
| Content rights | No third-party content that needs permission | Pictures and code are the owner's; Nunito is under the SIL Open Font License, included in the app |
| EU trader status | **Decide** | Must be declared even outside the EU. A trader's address, phone and email appear on the EU store page |
| Regions | **Decide** | All regions is the default |
| Seller name | Your legal name | A personal account always shows it |

### Age rating questionnaire

Answer **None** or **No** to every content and capability question: no web access,
no user-generated content shared with others, no messaging, social media,
location, dating, advertising, gambling, contests or loot boxes. The result must
be 4+.

- *Parental controls*: No. The multiplication question is a gate for single
  actions, not a tool to manage a child's use.
- *Age assurance*: No. The app asks iOS for an age range where a law requires it,
  but nothing in the app depends on the answer. The review notes say so.

## Notes for the reviewer

> Rainbow Attic is a drawing app for children aged 5 and under. No account or
> sign-in is needed, and the whole app works in airplane mode from the first launch.
>
> To try it: tap "Free draw" and draw with a finger. Try Magic for the rainbow
> brush, Stickers, and Coloring for the coloring pages. Tap Save, then My art. Close
> the app in the middle of a drawing and open it again: the drawing is still there.
>
> Parental gate: Share, Photo and For grown-ups, all in the ••• menu, first ask a
> multiplication question with a new pair of numbers each time. After three wrong
> answers it pauses for 30 seconds.
>
> The app has no links out, purchases, ads, analytics or third-party services, and
> makes no network requests. The privacy policy can be read inside the app under
> For grown-ups.
>
> Photos: the system photo picker is used, so the app has no access to the library.
> The purpose text for adding to Photos is there because the share sheet offers Save
> Image.
>
> Declared Age Range: the app calls this API only where the system reports that it
> is required. The app is the same for every age, so the result changes nothing and
> is not stored or sent.
>
> iPhone Duo: the app fills both displays, and a drawing carries on when the device
> is opened or closed.

A short recording from a real device helps, because Apple looks closely at apps
built on web pages (guideline 4.2).

## Screenshots

PNG or JPEG without transparency, up to 10 for each size, showing the app in use.

| Set | Pixels | Needed |
|---|---|---|
| iPhone 18 Pro | 1206 × 2622 | Yes |
| iPad 13-inch | 2064 × 2752 | Yes |
| iPhone Duo, outer | 1398 × 2034 | From April 2027; earns a badge now |
| iPhone Duo, inner | 2007 × 2853, or 2853 × 2007 | From April 2027; earns a badge now |

Use the same five pictures in each set:

1. A colorful drawing in progress in Little Artist
2. A coloring page, half filled in
3. Magic brushes and the mirror
4. Stickers on a scene
5. My art with an art book

They must come from the iOS app. The website draws emoji and some letters
differently.
