import { NextResponse } from "next/server";
import { throttle } from "../../../modules/authentication/throttle";
import { AppError } from "../../../shared/errors";
import { failure, mutationBody, sourceAddress } from "../../../shared/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await mutationBody(request);
    const email = typeof body.email === "string" ? body.email.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";
    const website = typeof body.website === "string" ? body.website : "";
    if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new AppError("Escribe un correo electrónico válido.");
    if (phone.length > 40) throw new AppError("Revisa el número de teléfono.");

    await throttle("contact-source", sourceAddress(request.headers), 20);
    await throttle("contact-email", email.toLowerCase(), 3);
    if (website) return NextResponse.json({ ok: true });

    const apiKey = process.env.RESEND_API_KEY;
    const inbox = process.env.CONTACT_INBOX_EMAIL;
    const sender = process.env.CONTACT_FROM_EMAIL;
    if (!apiKey || !inbox || !sender)
      throw new AppError(
        "El formulario no está disponible en este momento.",
        503,
      );

    const message = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        from: sender,
        to: [inbox],
        reply_to: email,
        subject: "Interés en el Club Fotográfico",
        text: [
          `Correo: ${email}`,
          `Teléfono: ${phone || "No proporcionado"}`,
        ].join("\n"),
      }),
    });
    if (!message.ok)
      throw new AppError(
        "No se pudo enviar tu mensaje. Intenta más tarde.",
        502,
      );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
