import { prepareTestDatabase, resetTestDatabase } from "../database";
import { closeDatabase } from "../../src/shared/db";
export default async function setup() {
  try {
    await prepareTestDatabase();
    await resetTestDatabase();
  } finally {
    await closeDatabase();
  }
}
