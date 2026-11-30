import React, { useEffect, useRef, useState } from "react";
import * as tf from "@tensorflow/tfjs";

const MODELO_URL = "/modelo-embarcaciones/";
const API = (import.meta.env.VITE_ML_URL || "http://localhost:8000").replace(/\/$/, "");

const NOMBRES = {
  lancha: "Lancha",
  rapido: "Rápido",
  ferry: "Ferry",
  otro: "Otro",
};
const CLASES_ESPERADAS = Object.keys(NOMBRES);

function etiquetaBonita(tipo) {
  return NOMBRES[tipo] || tipo;
}

export default function ClasificarFoto() {
  const [modelo, setModelo] = useState(null);
  const [labels, setLabels] = useState([]);
  const [preview, setPreview] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [error, setError] = useState("");
  const [msgModelo, setMsgModelo] = useState("");
  const [estadoModelo, setEstadoModelo] = useState("cargando");
  const [trabajando, setTrabajando] = useState(false);

  const imgRef = useRef(null);
  const urlVieja = useRef(null);

  async function traerHistorial() {
    try {
      const res = await fetch(API + "/api/clasificaciones/");
      const data = await res.json();
      if (!res.ok || !Array.isArray(data)) {
        setError("No se pudo leer el historial");
        return;
      }
      // solo muestro  5  recientes
      setHistorial(data.slice(0, 5));
    } catch (e) {
      setError("No se pudo conectar con la API para cargar el historial.");
    }
  }

  //  modelo + historial al entrar
  useEffect(() => {
    let vivo = true;
    let redCargada = null;

    async function iniciar() {
      try {
        const metaRes = await fetch(MODELO_URL + "metadata.json");
        const metaTxt = await metaRes.text();
        if (!metaRes.ok || metaTxt.trim().startsWith("<")) {
          throw new Error("No se encontró metadata.json.");
        }
        const meta = JSON.parse(metaTxt);
        if (
          !Array.isArray(meta.labels) ||
          meta.labels.length !== CLASES_ESPERADAS.length ||
          !CLASES_ESPERADAS.every((clase) => meta.labels.includes(clase))
        ) {
          throw new Error("El modelo no contiene las cuatro clases esperadas");
        }

        const red = await tf.loadLayersModel(MODELO_URL + "model.json");
        redCargada = red;
        if (!vivo) {
          red.dispose();
          redCargada = null;
          return;
        }
        setModelo(red);
        setLabels(meta.labels);
        setEstadoModelo("listo");
      } catch (e) {
        if (vivo) {
          const detalle = e instanceof Error ? e.message : "No se pudo cargar el modelo.";
          setEstadoModelo(detalle.includes("No se encontró") ? "ausente" : "invalido");
          setMsgModelo(detalle);
        }
      }
    }

    iniciar();
    traerHistorial();

    return () => {
      vivo = false;
      redCargada?.dispose();
    };
  }, []);

  // limpieza de objectURL al salir
  useEffect(() => {
    return () => {
      if (urlVieja.current) URL.revokeObjectURL(urlVieja.current);
    };
  }, []);

  function onElegirFoto(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (urlVieja.current) URL.revokeObjectURL(urlVieja.current);
    const url = URL.createObjectURL(file);
    urlVieja.current = url;

    setResultado(null);
    setError("");
    setPreview(url);
  }

  async function clasificar() {
    if (!modelo || !imgRef.current || labels.length === 0) return;

    setTrabajando(true);
    setError("");
    let tensorSalida = null;

    try {
      // Teachable Machine
      tensorSalida = tf.tidy(() => {
        const pixels = tf.browser.fromPixels(imgRef.current);
        const h = pixels.shape[0];
        const w = pixels.shape[1];
        const lado = Math.min(h, w);
        const y0 = Math.floor((h - lado) / 2);
        const x0 = Math.floor((w - lado) / 2);
        const crop = pixels.slice([y0, x0, 0], [lado, lado, 3]);
        const resized = tf.image.resizeBilinear(crop, [224, 224]);
        const normalizado = resized.toFloat().div(127.5).sub(1).expandDims(0);
        return modelo.predict(normalizado);
      });

      const probs = Array.from(await tensorSalida.data());
      let mejor = 0;
      for (let i = 1; i < probs.length; i++) {
        if (probs[i] > probs[mejor]) mejor = i;
      }

      const tipo = labels[mejor];
      if (!tipo) throw new Error("El modelo devolvió una clase desconocida");

      const item = {
        tipo: tipo,
        confianza: probs[mejor],
        origen: "web",
      };
      setResultado(item);

      // solo tipo + confianza
      const res = await fetch(API + "/api/clasificaciones/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!res.ok) {
        throw new Error("No se guardó en el historial (HTTP " + res.status + ")");
      }
      await traerHistorial();
    } catch (e) {
      setError(e.message || "Falló la clasificación");
    }

    if (tensorSalida) tensorSalida.dispose();
    setTrabajando(false);
  }

  const listo = modelo && labels.length > 0;

  return (
    <section className="panel panel-clasificar">
      <span className="eyebrow">Visión inteligente</span>
      <h1>Clasificar foto</h1>
      <p className="intro">
        La clasificación ocurre en tu navegador. Solo se guarda la clase y la confianza, no la imagen.
      </p>

      <label className="archivo">
        Elegir foto
        <input
          type="file"
          accept="image/*"
          disabled={!listo}
          aria-describedby={!listo ? "estado-modelo" : undefined}
          onChange={onElegirFoto}
        />
      </label>

      <div
        id="estado-modelo"
        className={`estado-modelo estado-${estadoModelo}`}
        role={estadoModelo === "invalido" ? "alert" : "status"}
      >
        <span className="estado-indicador" aria-hidden="true" />
        <div>
          <strong>
            {estadoModelo === "cargando" && "Cargando clasificador"}
            {estadoModelo === "listo" && "Clasificador listo"}
            {estadoModelo === "ausente" && "Modelo pendiente de instalación"}
            {estadoModelo === "invalido" && "No se pudo cargar el modelo"}
          </strong>
          {estadoModelo === "cargando" && <p>Estamos preparando TensorFlow.js.</p>}
          {estadoModelo === "listo" && <p>Selecciona una foto para clasificarla.</p>}
          {estadoModelo === "ausente" && (
            <p>
              Copia <code>model.json</code>, <code>metadata.json</code> y <code>weights.bin</code> en
              <code> frontend/public/modelo-embarcaciones/</code>.
            </p>
          )}
          {estadoModelo === "invalido" && <p>{msgModelo}</p>}
        </div>
      </div>

      {preview && (
        <img
          ref={imgRef}
          className="foto"
          src={preview}
          alt="foto a clasificar"
          width={300}
          onLoad={clasificar}
        />
      )}

      {trabajando && <p>Clasificando...</p>}

      {resultado && (
        <h2>
          {etiquetaBonita(resultado.tipo)} · {Math.round(resultado.confianza * 100)} %
        </h2>
      )}

      {error && <p className="error">{error}</p>}

      <h2 className="section-title">Últimas clasificaciones</h2>
      {historial.length === 0 ? (
        <p>Aún no hay clasificaciones en el historial.</p>
      ) : (
        <ul className="historial">
          {historial.map((c) => (
            <li key={c.id}>
              {etiquetaBonita(c.tipo)} · {Math.round(c.confianza * 100)} % · {c.origen}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
