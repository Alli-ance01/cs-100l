import { NextResponse } from "next/server";
import { RepAuthError, verifyRepFromRequest } from "@/lib/firebase-admin";
import { SEED_COURSES, SEED_SLOTS, SEED_VENUES } from "@/lib/seed-data";

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const { db } = await verifyRepFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const force = Boolean(body?.force);

    if (!force) {
      const existingCourses = await db.collection("courses").limit(1).get();
      if (!existingCourses.empty) {
        return NextResponse.json(
          {
            ok: false,
            alreadySeeded: true,
            message: "Timetable already has courses. Pass force: true to overwrite seed items.",
          },
          { status: 409 }
        );
      }
    }

    const batch = db.batch();

    for (const venue of SEED_VENUES) {
      batch.set(db.collection("venues").doc(venue.id), venue);
    }
    for (const course of SEED_COURSES) {
      batch.set(db.collection("courses").doc(course.id), course);
    }
    for (const slot of SEED_SLOTS) {
      batch.set(db.collection("scheduleSlots").doc(slot.id), slot);
    }

    await batch.commit();

    return NextResponse.json({
      ok: true,
      seeded: {
        venues: SEED_VENUES.length,
        courses: SEED_COURSES.length,
        slots: SEED_SLOTS.length,
      },
    });
  } catch (err) {
    if (err instanceof RepAuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("POST /api/seed error:", err);
    return NextResponse.json({ error: "Failed to seed UI 100L data." }, { status: 500 });
  }
}
