import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import initEditor, { Studio } from "zigzag-embroidery/editor";

const $ = (id) => document.getElementById(id);
let selectedFont = "serif";
let studio = null;
let engineReady = false;

const fontMap = {
  serif: 'Georgia',
  script: 'cursive',
  sans: 'Arial',
  round: 'Trebuchet MS'
};

function setStatus(message) { $("status").textContent = message; }
function updatePreview() {
  const name = $("nameInput").value || "Seu nome";
  $("previewName").textContent = name;
  $("previewName").className = `preview-name ${selectedFont}`;
  $("charCount").textContent = $("nameInput").value.length;
}
$("nameInput").addEventListener("input", updatePreview);
document.querySelectorAll(".font-choice").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".font-choice").forEach((b) => b.classList.remove("selected"));
    button.classList.add("selected");
    selectedFont = button.dataset.font;
    updatePreview();
  });
});

function projectData() {
  return {
    app: "Oficina — Nomes para Bordar",
    version: "0.2.0",
    name: $("nameInput").value,
    font: selectedFont,
    width_mm: Number($("width").value),
    height_mm: Number($("height").value),
    stitch: $("stitch").value,
    spacing_mm: Number($("spacing").value),
    compensation_mm: Number($("comp").value),
    saved_at: new Date().toISOString()
  };
}
function saveProject() {
  const data = projectData();
  if (!data.name.trim()) return setStatus("Digite um nome antes de salvar.");
  try {
    const list = JSON.parse(localStorage.getItem("oficina-projects") || "[]");
    list.push(data);
    localStorage.setItem("oficina-projects", JSON.stringify(list));
    setStatus("Projeto salvo neste aparelho.");
  } catch {
    setStatus("Não foi possível salvar o projeto.");
  }
}
$("saveBtn").addEventListener("click", saveProject);
$("saveBottom").addEventListener("click", saveProject);

async function startEngine() {
  try {
    await initEditor();
    studio = new Studio();
    engineReady = true;
    $("engineStatus").textContent = "Motor ZigZag WebAssembly carregado localmente.";
    $("previewStatus").textContent = "Motor pronto. Gere uma matriz para calcular os pontos.";
  } catch (error) {
    engineReady = false;
    $("engineStatus").textContent = "Não foi possível carregar o motor: " + error.message;
  }
}

// Text is supplied as SVG, then digitized by ZigZag's editor engine.
// The engine plans stitches and writes the actual machine format.
function makeSvg(data) {
  const width = data.width_mm;
  const height = data.height_mm;
  const type = data.stitch === "satin" ? "satin" : "run";
  const spacing = data.spacing_mm;
  const pull = data.compensation_mm;
  const safeName = data.name.replace(/[<>&"']/g, ch => ({
    "<":"&lt;", ">":"&gt;", "&":"&amp;", '"':"&quot;", "'":"&apos;"
  }[ch]));
  const font = fontMap[data.font] || "Georgia";
  const fontSize = height * 0.78;
  const baseline = height * 0.82;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
    <g id="nome ${type} s=${spacing} pc=${pull} u=0">
      <text x="${width/2}" y="${baseline}" text-anchor="middle" font-family="${font}" font-size="${fontSize}" font-weight="normal" fill="#000000">${safeName}</text>
    </g>
  </svg>`;
}

async function savePes(bytes, filename) {
  if (Capacitor.isNativePlatform()) {
    const result = await Filesystem.writeFile({
      path: filename, data: bytesToBase64(bytes), directory: Directory.Cache
    });
    await Share.share({ title: filename, text: "Matriz de bordado gerada pela Oficina.", url: result.uri, dialogTitle: "Salvar ou compartilhar matriz PES" });
  } else {
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
}
function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i=0; i<bytes.length; i+=chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i+chunk));
  }
  return btoa(binary);
}

$("exportBtn").addEventListener("click", async () => {
  const data = projectData();
  if (!data.name.trim()) return setStatus("Digite um nome antes de gerar a matriz.");
  if (!engineReady || !studio) return setStatus("O motor de bordado não foi carregado. Não é possível gerar PES.");
  if (!(data.width_mm > 0 && data.height_mm > 0 && data.spacing_mm > 0)) return setStatus("Confira as medidas e o espaçamento.");
  try {
    setStatus("Calculando os pontos de bordado…");
    const svg = makeSvg(data);
    studio.add_svg(svg, 0, 0, data.width_mm);
    studio.run_tool("set_document", JSON.stringify({ fabric: "towel", hoop: "100x100" }));
    studio.plan();
    const result = studio.export("pes");
    if (!result || !result.length) throw new Error("O motor não retornou dados PES.");
    const filename = (data.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9_-]+/g, "_") || "nome") + ".pes";
    await savePes(result, filename);
    $("previewStatus").textContent = "Matriz PES calculada pelo motor ZigZag. Faça teste de costura antes de produzir.";
    setStatus(`Arquivo ${filename} preparado. Confira o arquivo na máquina antes de bordar.`);
  } catch (error) {
    console.error(error);
    setStatus("Falha ao gerar PES: " + error.message);
  }
});
updatePreview();
startEngine();
