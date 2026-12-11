import { clipFile, spokenText } from "./spoken-text.ts";

const cases: [string, number | null, string | null, boolean, string][] = [
  ["Kylning & överföring", 0, "Kok", true, "Timern är klar. Nästa steg: Kylning & överföring."],
  ["40 g Citra (Boil)", 0, "Kok", true, "Timern är klar. Nästa steg: 40 g Citra (Boil)."],
  ["40 g Citra (Boil)", 600, "Kok", true, "Dags för humlegiva. 40 gram Citra."],
  ["12.5 g Saaz (Aroma)", 300, "Kok", true, "Dags för humlegiva. 12,5 gram Saaz."],
  ["12,5 g East Kent Goldings (Boil)", 300, "Kok", true, "Dags för humlegiva. 12,5 gram East Kent Goldings."],
  ["Höj till 72 °C — Försockringsrast", 1800, "Mäsk", true, "Rasten är klar. Höj till 72 grader för Försockringsrast."],
  ["Höj till 67.5 °C — Betarast", 1800, "Mäsk", true, "Rasten är klar. Höj till 67,5 grader för Betarast."],
  ["Höj till — Utmäskning", 600, "Mäsk", true, "Rasten är klar. Dags för Utmäskning."],
  ["Tillsätt whirlpool-humle @ 80 °C", 60, "Kok", true, "Kyl till 80 grader och tillsätt whirlpoolhumlen."],
  ["Koppla in kylaren", 900, "Kok", true, "15 minuter kvar. Ställ ventilen mot whirlpool och starta cirkulationen genom kylaren."],
  ["Starta kylaren", 570, "Kok", true, "10 minuter kvar. Ställ ventilen mot whirlpool och starta cirkulationen genom kylaren."],
  ["Whirlpool 20 min @ 80 °C — Irish moss + jästnäring", 900, "Kok", true, "Whirlpool 20 min vid 80 grader. Irish moss och jästnäring."],
  ["Rör om.", 900, "Kok", true, "Rör om."],
  ["Testtimern", null, "Testtimern", false, "Testtimern är klar."],
];

for (const [label, time, timerLabel, hasMilestones, expected] of cases) {
  Deno.test(`spokenText ${JSON.stringify(label)} @ ${time} (${hasMilestones ? "milstolpe" : "timer"})`, () => {
    const got = spokenText(label, time, timerLabel, hasMilestones);
    if (got !== expected) throw new Error(`${got} != ${expected}`);
  });
}

Deno.test("clipFile is bd- plus the first 12 hex of sha1(text)", async () => {
  // sha1("abc") = a9993e364706816aba3e25717850c26c9cd0d89d
  if (await clipFile("abc") !== "bd-a9993e364706") throw new Error(await clipFile("abc"));
  if (await clipFile("Dags för humlegiva. 40 gram Citra.") !== await clipFile("Dags för humlegiva. 40 gram Citra.")) throw new Error("not stable");
});
