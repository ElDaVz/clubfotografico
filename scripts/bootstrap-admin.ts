import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { bootstrapAdmin } from "../src/modules/authentication/service";
import { closeDatabase } from "../src/shared/db";
import { AppError, text } from "../src/shared/errors";

async function password(prompt: string): Promise<string> {
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolve, reject) => {
    let value = "";
    const finish = () => {
      stdin.off("data", read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const read = (chunk: string) => {
      for (const character of chunk) {
        if (character === "\u0003") {
          finish();
          reject(new AppError("Operación cancelada."));
          return;
        }
        if (character === "\r" || character === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (character === "\u007f" || character === "\b")
          value = [...value].slice(0, -1).join("");
        else if (character >= " ") value += character;
      }
    };
    stdin.on("data", read);
  });
}

try {
  if (!stdin.isTTY || !stdout.isTTY)
    throw new AppError(
      "Usa una terminal interactiva; no pases contraseñas como argumentos.",
    );
  if (process.argv.slice(2).some((arg) => arg !== "--recover"))
    throw new AppError("Única opción permitida: --recover.");
  const readline = createInterface({ input: stdin, output: stdout });
  const username = await readline.question("Usuario administrador: ");
  const recover = process.argv.includes("--recover");
  const name = recover
    ? null
    : text(await readline.question("Nombre completo: "), "Nombre", 120);
  readline.close();
  const first = await password("Contraseña (no se muestra): ");
  const second = await password("Confirma la contraseña: ");
  if (first !== second) throw new AppError("Las contraseñas no coinciden.");
  await bootstrapAdmin(username, first, recover, name);
  console.log(
    "Administrador configurado. Las sesiones anteriores se invalidan al recuperar.",
  );
} catch (error) {
  console.error(
    error instanceof AppError
      ? error.message
      : "No fue posible configurar el administrador. Revisa la conexión y el estado de la cuenta.",
  );
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
