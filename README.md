# CSDesk — UI Computer Science (Class of 2K31)

Real-time class hub and anonymous **OpenDesk** portal for **University of Ibadan Computer Science (Class of 2K31)**.

## Modes
- **Course Hub**:
  - **Schedule (`/`)**: Live virtual class links (Zoom, Google Meet, UI LMS, Telegram, Teams) + physical campus venue tracking with auto-resetting date-specific overrides (`Post Link`, `Change Venue`, `Reschedule`, `Live Now`, `Cancelled`).
  - **Tasks & LMS (`/tasks`)**: Assignments, UI LMS discussions, quizzes, and activities with WAT deadline countdowns, direct portal links, and per-device completion checkboxes.
  - **Academic Library (`/resources`)**: Subject-organized study materials (lecture notes, textbooks, past questions, lab manuals, videos) with an in-app Google Drive/PDF reader modal and 1-tap direct downloads.
  - **Announcements (`/updates`)**: Pinned official notices, course updates, direct links, and 1-tap WhatsApp forwarding.
  - **Campus Venues (`/venues`)**: Searchable UI venue directory with landmark notes and Google Maps links.
- **OpenDesk (`/opendesk`)**:
  - Anonymous feedback, complaints, and suggestions sent privately to the Class Rep & Assistant Rep.
  - Private reply tracking via device-saved tracking codes (`OD-XXXX`).
  - Hybrid moderation allowing Reps to publish anonymized Q&As to the public OpenDesk Board with student upvoting.
- **Course Rep Console (`/rep`)**:
  - Authenticated Lead Rep & Assistant Rep dashboard with Web Push notifications, 1-tap WhatsApp alert sharing, and full timetable/task/library/notice/OpenDesk management.

## Environment Variables
See `.env.example` for all required Firebase Client, Firebase Admin, VAPID Web Push, and Lead Rep bootstrap keys.
