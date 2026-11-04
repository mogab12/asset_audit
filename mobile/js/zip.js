// Escritor de .zip mínimo (método STORE, sem compressão) — sem depender de
// nenhuma biblioteca de terceiros. As fotos já são JPEG (já comprimido),
// então comprimir de novo o conteúdo do .zip não compensa.

const TABELA_CRC32 = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = TABELA_CRC32[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dataHoraDos(data) {
  const hora = ((data.getHours() << 11) | (data.getMinutes() << 5) | (data.getSeconds() >> 1)) & 0xffff;
  const dia = (((data.getFullYear() - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate()) & 0xffff;
  return { hora, dia };
}

const u16 = (vista, pos, valor) => vista.setUint16(pos, valor, true);
const u32 = (vista, pos, valor) => vista.setUint32(pos, valor, true);

// Monta os bytes crus do .zip (sem Blob) — facilita testar sem depender do DOM.
export function montarZipBytes(arquivos, agora = new Date()) {
  const codificador = new TextEncoder();
  const { hora, dia } = dataHoraDos(agora);
  const entradas = arquivos.map((arquivo) => ({
    nome: codificador.encode(arquivo.caminho),
    dados: arquivo.bytes,
    crc: crc32(arquivo.bytes),
  }));

  const TAM_LOCAL = 30;
  const TAM_CENTRAL = 46;
  const TAM_FIM = 22;

  let tamanhoTotal = TAM_FIM;
  for (const entrada of entradas) {
    tamanhoTotal += TAM_LOCAL + entrada.nome.length + entrada.dados.length;
    tamanhoTotal += TAM_CENTRAL + entrada.nome.length;
  }

  const saida = new Uint8Array(tamanhoTotal);
  const vista = new DataView(saida.buffer);
  const offsetsLocais = [];
  let pos = 0;

  for (const entrada of entradas) {
    offsetsLocais.push(pos);
    u32(vista, pos, 0x04034b50); pos += 4;
    u16(vista, pos, 20); pos += 2;      // versão necessária p/ extrair
    u16(vista, pos, 0x0800); pos += 2;  // flag: nome de arquivo em UTF-8
    u16(vista, pos, 0); pos += 2;       // método: STORE (sem compressão)
    u16(vista, pos, hora); pos += 2;
    u16(vista, pos, dia); pos += 2;
    u32(vista, pos, entrada.crc); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u16(vista, pos, entrada.nome.length); pos += 2;
    u16(vista, pos, 0); pos += 2;        // sem campo extra
    saida.set(entrada.nome, pos); pos += entrada.nome.length;
    saida.set(entrada.dados, pos); pos += entrada.dados.length;
  }

  const inicioDiretorio = pos;
  entradas.forEach((entrada, indice) => {
    u32(vista, pos, 0x02014b50); pos += 4;
    u16(vista, pos, 20); pos += 2;       // versão que gerou
    u16(vista, pos, 20); pos += 2;       // versão necessária
    u16(vista, pos, 0x0800); pos += 2;
    u16(vista, pos, 0); pos += 2;
    u16(vista, pos, hora); pos += 2;
    u16(vista, pos, dia); pos += 2;
    u32(vista, pos, entrada.crc); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u32(vista, pos, entrada.dados.length); pos += 4;
    u16(vista, pos, entrada.nome.length); pos += 2;
    u16(vista, pos, 0); pos += 2;        // campo extra
    u16(vista, pos, 0); pos += 2;        // comentário do arquivo
    u16(vista, pos, 0); pos += 2;        // disco inicial
    u16(vista, pos, 0); pos += 2;        // atributos internos
    u32(vista, pos, 0); pos += 4;        // atributos externos
    u32(vista, pos, offsetsLocais[indice]); pos += 4;
    saida.set(entrada.nome, pos); pos += entrada.nome.length;
  });
  const tamanhoDiretorio = pos - inicioDiretorio;

  u32(vista, pos, 0x06054b50); pos += 4;
  u16(vista, pos, 0); pos += 2;
  u16(vista, pos, 0); pos += 2;
  u16(vista, pos, entradas.length); pos += 2;
  u16(vista, pos, entradas.length); pos += 2;
  u32(vista, pos, tamanhoDiretorio); pos += 4;
  u32(vista, pos, inicioDiretorio); pos += 4;
  u16(vista, pos, 0); pos += 2;         // sem comentário do arquivo .zip

  return saida;
}

export function criarZip(arquivos) {
  return new Blob([montarZipBytes(arquivos)], { type: "application/zip" });
}
