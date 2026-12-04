const { DateTime } = require("luxon");
const MarkdownIt = require("markdown-it");
const pluginRss = require("@11ty/eleventy-plugin-rss");
const path = require("path");
const categorias = require("./src/_data/categorias.js");
const { generarImagenesOg, slugOg, construirTitulo } = require("./lib/og-imagenes");

const cacheTitulos = new Map();
function tituloLegible(datos) {
  const titulo = datos.title || "";
  if (cacheTitulos.has(titulo)) return cacheTitulos.get(titulo);
  const cuerpo = [datos.explicacion, datos.analogia, datos.puente, datos.reflexion].filter(Boolean).join(" ");
  const resultado = construirTitulo(titulo, cuerpo) || titulo;
  cacheTitulos.set(titulo, resultado);
  return resultado;
}

const md = new MarkdownIt({ html: false, breaks: false });

let entradasParaOg = [];

function contarPalabras(texto) {
  if (!texto) return 0;
  const limpio = texto
    .replace(/[#*_>`~]/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  return limpio.trim().split(/\s+/).filter(Boolean).length;
}

const MAPA_ACENTOS = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U", Ü: "U" };

function letraInicial(titulo) {
  const letra = titulo.trim().charAt(0).toUpperCase();
  return MAPA_ACENTOS[letra] || letra;
}

function buscarCategoria(slug) {
  return (
    categorias.find((c) => c.slug === slug) || {
      slug: slug,
      nombre: slug,
      emoji: "⚪",
      color: "#8c3a2b",
      colorSuave: "#eee2cf",
    }
  );
}

const MADUREZ = {
  boceto: { nivel: 1, emoji: "🌱", etiqueta: "Idea en boceto", color: "#8a9a5b" },
  desarrollo: { nivel: 2, emoji: "🌿", etiqueta: "En desarrollo", color: "#5c8a52" },
  madura: { nivel: 3, emoji: "🌳", etiqueta: "Idea madura", color: "#3d6b3d" },
};

function buscarMadurez(slug) {
  return MADUREZ[slug] || MADUREZ.madura;
}

function extraerYNumerarCitas(campos) {
  const numeroPorUrl = new Map();
  const fuentes = [];
  const patronCita = /\[\]\(([^)]+)\)/g;

  function numeroPara(urlCruda) {
    const url = urlCruda.trim();
    if (!numeroPorUrl.has(url)) {
      const numero = fuentes.length + 1;
      numeroPorUrl.set(url, numero);
      fuentes.push({ numero, url });
    }
    return numeroPorUrl.get(url);
  }

  const procesados = campos.map((texto) => {
    if (!texto) return texto;
    return texto.replace(patronCita, (coincidencia, url) => {
      const numero = numeroPara(url);
      return `[[${numero}]](#fuente-${numero})`;
    });
  });

  return { procesados, fuentes };
}

function slugificar(texto) {
  return texto
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

module.exports = function (eleventyConfig) {
  eleventyConfig.addPlugin(pluginRss);

  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/img");
  eleventyConfig.addPassthroughCopy("src/admin");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/favicon.svg");
  eleventyConfig.addPassthroughCopy("src/favicon-32.png");
  eleventyConfig.addPassthroughCopy("src/favicon-16.png");
  eleventyConfig.addPassthroughCopy("src/favicon-180-apple-touch-icon.png");

  eleventyConfig.addFilter("dateToIso", (fecha) => {
    return DateTime.fromJSDate(fecha, { zone: "utc" }).toISODate();
  });

  eleventyConfig.addFilter("fechaLarga", (fecha) => {
    return DateTime.fromJSDate(fecha, { zone: "utc" })
      .setLocale("es")
      .toFormat("d 'de' LLLL 'de' yyyy");
  });

  eleventyConfig.addFilter("fechaCorta", (fecha) => {
    return DateTime.fromJSDate(fecha, { zone: "utc" })
      .setLocale("es")
      .toFormat("dd/LL/yyyy");
  });

  eleventyConfig.addFilter("fechaMedia", (fecha) => {
    return DateTime.fromJSDate(fecha, { zone: "utc" })
      .setLocale("es")
      .toFormat("d LLL yyyy")
      .replace(".", "");
  });

  eleventyConfig.addFilter("mesAnio", (fecha) => {
    return DateTime.fromJSDate(fecha, { zone: "utc" })
      .setLocale("es")
      .toFormat("LLLL 'de' yyyy");
  });

  // Los títulos se escriben en MAYÚSCULAS en el panel. Para mostrarlos en la
  // web se pasan a mayúscula/minúscula normal (respetando nombres propios),
  // igual que en las imágenes de vista previa. El dato guardado no cambia.
  eleventyConfig.addFilter("tituloEntrada", (entrada) =>
    entrada && entrada.data ? tituloLegible(entrada.data) : ""
  );
  eleventyConfig.addFilter("tituloLegible", (titulo, explicacion, analogia, puente, reflexion) =>
    tituloLegible({ title: titulo, explicacion, analogia, puente, reflexion })
  );

  eleventyConfig.addFilter("contarCategoria",(entradas, slug) =>
    (entradas || []).filter((e) => e.data.categoria === slug).length
  );

  eleventyConfig.addFilter("markdown", (texto) => {
    if (!texto) return "";
    // Un párrafo que es solo negrita funciona como subtítulo dentro de la entrada.
    return md
      .render(texto)
      .replace(/<p><strong>([^<]+)<\/strong><\/p>/g, '<p class="subtitulo"><strong>$1</strong></p>');
  });

  eleventyConfig.addFilter("citas", extraerYNumerarCitas);

  eleventyConfig.addFilter("hostnameLimpio", (url) => {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (err) {
      return url;
    }
  });

  eleventyConfig.addFilter("ogImagen", (fileSlug) => `/img/og/${slugOg(fileSlug)}.png`);

  eleventyConfig.addFilter("categoriaInfo", buscarCategoria);

  eleventyConfig.addFilter("madurezInfo", buscarMadurez);

  eleventyConfig.addFilter("slugSubcategoria", (texto) =>
    texto ? slugificar(texto) : ""
  );

  eleventyConfig.addFilter(
    "tiempoLectura",
    (explicacion, analogia, puente, reflexion, contenido) => {
      const total =
        contarPalabras(explicacion) +
        contarPalabras(analogia) +
        contarPalabras(puente) +
        contarPalabras(reflexion) +
        contarPalabras(contenido);
      const minutos = Math.max(1, Math.round(total / 200));
      return `${minutos} min de lectura`;
    }
  );

  eleventyConfig.addFilter("urlsJSON", (entradas) => {
    return JSON.stringify(entradas.map((e) => e.url));
  });

  eleventyConfig.addFilter("json", (obj) => JSON.stringify(obj));

  eleventyConfig.addFilter("resolverEntradas", (slugs, todas) => {
    if (!slugs || !slugs.length || !todas) return [];
    return slugs
      .map((slug) => todas.find((e) => e.fileSlug === slug))
      .filter(Boolean);
  });

  eleventyConfig.addFilter("alfabetico", (entradas) => {
    if (!entradas || !entradas.length) return [];
    const ordenadas = [...entradas].sort((a, b) =>
      a.data.title.trim().localeCompare(b.data.title.trim(), "es", { sensitivity: "base" })
    );
    const grupos = [];
    let actual = null;
    ordenadas.forEach((entrada) => {
      const letra = letraInicial(entrada.data.title);
      if (!actual || actual.letra !== letra) {
        actual = { letra, entradas: [] };
        grupos.push(actual);
      }
      actual.entradas.push(entrada);
    });
    return grupos;
  });

  eleventyConfig.addFilter("letrasConEntradas", (entradas) => {
    if (!entradas) return [];
    const set = new Set();
    entradas.forEach((e) => set.add(letraInicial(e.data.title)));
    return Array.from(set);
  });

  eleventyConfig.addGlobalData("anioActual", () => new Date().getFullYear());

  eleventyConfig.addGlobalData("alfabeto", () => [
    "A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M",
    "N", "Ñ", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z",
  ]);

  eleventyConfig.addCollection("entradas", (collectionApi) => {
    const lista = collectionApi.getFilteredByGlob("src/entradas/*.md").sort((a, b) => {
      return b.date - a.date;
    });
    entradasParaOg = lista;
    return lista;
  });

  eleventyConfig.on("eleventy.after", async ({ dir }) => {
    try {
      await generarImagenesOg({
        entradas: entradasParaOg,
        categorias,
        carpetaSalida: path.join(dir.output, "img", "og"),
        imagenPorDefecto: path.join(dir.input, "img", "og", "og-default.png"),
      });
    } catch (err) {
      console.error("[og] Falló la generación de imágenes por entrada:", err);
    }
  });

  eleventyConfig.addCollection("subcategorias", (collectionApi) => {
    const entradas = collectionApi.getFilteredByGlob("src/entradas/*.md");
    const mapa = new Map();

    entradas.forEach((e) => {
      const texto = (e.data.subcategoria || "").trim();
      if (!texto) return;
      const slug = slugificar(texto);
      if (!slug || mapa.has(slug)) return;
      mapa.set(slug, { slug, nombre: texto });
    });

    return Array.from(mapa.values()).sort((a, b) =>
      a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" })
    );
  });

  eleventyConfig.addCollection("grafo", (collectionApi) => {
    const entradas = collectionApi.getFilteredByGlob("src/entradas/*.md");

    const nodes = entradas.map((e) => {
      const cat = buscarCategoria(e.data.categoria);
      return {
        id: e.fileSlug,
        titulo: tituloLegible(e.data),
        url: e.url,
        color: cat.color,
      };
    });

    const idsValidos = new Set(nodes.map((n) => n.id));
    const vistos = new Set();
    const edges = [];

    entradas.forEach((e) => {
      const relacionadas = e.data.relacionadas || [];
      relacionadas.forEach((rel) => {
        if (!idsValidos.has(rel) || rel === e.fileSlug) return;
        const clave = [e.fileSlug, rel].sort().join("::");
        if (vistos.has(clave)) return;
        vistos.add(clave);
        edges.push({ source: e.fileSlug, target: rel });
      });
    });

    return { nodes, edges };
  });

  eleventyConfig.addCollection("talDiaComoHoy", (collectionApi) => {
    const entradas = collectionApi.getFilteredByGlob("src/entradas/*.md");
    return entradas.map((e) => {
      const cat = buscarCategoria(e.data.categoria);
      return {
        url: e.url,
        titulo: tituloLegible(e.data),
        fecha: e.date.toISOString().slice(0, 10),
        emoji: cat.emoji,
        color: cat.color,
        colorSuave: cat.colorSuave,
      };
    });
  });

  eleventyConfig.addCollection("vistaPrevia", (collectionApi) => {
    const entradas = collectionApi.getFilteredByGlob("src/entradas/*.md");
    const mapa = {};

    entradas.forEach((e) => {
      const cat = buscarCategoria(e.data.categoria);
      const total =
        contarPalabras(e.data.explicacion) +
        contarPalabras(e.data.analogia) +
        contarPalabras(e.data.puente) +
        contarPalabras(e.data.reflexion);
      const minutos = Math.max(1, Math.round(total / 200));

      mapa[e.url] = {
        titulo: tituloLegible(e.data),
        resumen: e.data.resumen || "",
        emoji: cat.emoji,
        nombre: cat.nombre,
        color: cat.color,
        minutos: minutos,
      };
    });

    return mapa;
  });

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
  };
};
