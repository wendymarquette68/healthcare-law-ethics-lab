# Classroom deployment

Import this repository into Vercel with the Other framework preset and the repository root as the output. The HTML and JavaScript are static; api/classroom.mjs is a Node function. Apply classroom.sql once in the chosen Supabase project (already applied in Dr. Whitner's active project).

Configure these server environment variables in Vercel and redeploy:

- SUPABASE_URL: the active project's HTTPS API URL.
- SUPABASE_SERVICE_ROLE_KEY: server-only service role credential. Never put it in the website or send it to students.
- CLASSROOM_JOIN_CODE: class entry code given to students.
- CLASSROOM_INSTRUCTOR_KEY: long random private value for dashboard access and session signing.
- LIVEKIT_URL: the LiveKit project's wss URL.
- LIVEKIT_API_KEY and LIVEKIT_API_SECRET: server credentials for that project.

Open meeting.html, expand Instructor controls, authenticate and start a meeting. Give all students the same page URL and classroom code. On joining, each student is randomly placed in one of the smallest teams with an open seat. Teams 1–12 hold three participants and team 13 holds four, for a total of 40 seats. Each student uses the same browser throughout the lesson. An HttpOnly session cookie retains their seat on refresh. A vote replaces that browser's earlier choice until the instructor closes the poll. A fresh meeting resets the prior session. End the meeting only after the debrief. No long-term ballot archive is provided.

Before class, test two devices in one room and a third in another on the classroom Wi-Fi. Allow microphone access, use earbuds, hold the talk button, release and confirm muting. Confirm each browser retains its team and seat after refresh. Check that devices in different teams cannot hear each other. Submit votes, change one, and reveal results. For the next class, start a fresh meeting or continue the open one.