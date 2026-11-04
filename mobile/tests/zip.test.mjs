// Rode com: npm test (em mobile/) ou node --test tests/zip.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { crc32, montarZipBytes, criarZip } from "../js/zip.js";

test("crc32 do vazio é zero", () => {
  assert.equal(crc32(new TextEncoder().encode("")), 0);
});

test("montarZipBytes: round-trip via unzip (CRC/estrutura) e zipfile do Python (conteúdo/nomes)", () => {
  const arquivos = [
    { caminho: "Pronto Socorro/Monitor sem plaqueta (#1)/foto-1.jpg", bytes: new TextEncoder().encode("conteudo-1") },
    { caminho: "Pronto Socorro/Monitor sem plaqueta (#1)/foto-2.jpg", bytes: new TextEncoder().encode("conteudo-2-um-pouco-maior") },
    { caminho: "UTI/Bomba de infusão (#2)/foto-1.jpg", bytes: new Uint8Array([0, 1, 2, 255, 254, 10]) },
  ];
  const bytes = montarZipBytes(arquivos, new Date(2026, 10, 4, 10, 30, 0));

  const dir = mkdtempSync(path.join(tmpdir(), "ziptest-"));
  try {
    const arquivoZip = path.join(dir, "teste.zip");
    writeFileSync(arquivoZip, bytes);

    // unzip -t valida CRC-32 e estrutura do arquivo inteiro (independente do
    // zipfile do Python abaixo — duas implementações concordando).
    execFileSync("unzip", ["-t", arquivoZip]);

    // A `unzip` do Info-ZIP desta máquina (6.00/2009) não decodifica nomes
    // de arquivo UTF-8 corretamente na extração, mesmo com a flag de nome em
    // UTF-8 certa (bug/limitação conhecida dessa versão) — por isso a
    // verificação de conteúdo/nomes usa o `zipfile` do Python (lê a flag de
    // UTF-8 corretamente, igual Windows/macOS/7-Zip/Android fariam).
    const saidaJson = execFileSync("python3", ["-I", "-c", `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    print(json.dumps({nome: list(z.read(nome)) for nome in z.namelist()}))
`, arquivoZip], { encoding: "utf8" });
    const extraido = JSON.parse(saidaJson);

    assert.deepEqual(Object.keys(extraido).sort(), arquivos.map((a) => a.caminho).sort());
    for (const arquivo of arquivos) {
      assert.deepEqual(new Uint8Array(extraido[arquivo.caminho]), arquivo.bytes, arquivo.caminho);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("criarZip devolve um Blob de application/zip", () => {
  const blob = criarZip([{ caminho: "a.txt", bytes: new TextEncoder().encode("x") }]);
  assert.ok(blob instanceof Blob);
  assert.equal(blob.type, "application/zip");
});
