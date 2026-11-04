// Redimensiona e comprime uma foto antes de guardar no IndexedDB, pra não
// estourar o armazenamento do celular com fotos de câmera em alta resolução
// (a plaqueta/nº de série continua legível em ~1600px).
export async function comprimirImagem(arquivo, { ladoMaximo = 1600, qualidade = 0.8 } = {}) {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
  const largura = Math.round(bitmap.width * escala);
  const altura = Math.round(bitmap.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  canvas.getContext("2d").drawImage(bitmap, 0, 0, largura, altura);
  bitmap.close();

  return await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Falha ao gerar a imagem."))),
      "image/jpeg",
      qualidade
    );
  });
}
