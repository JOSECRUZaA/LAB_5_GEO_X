// ========== INICIALIZACIÓN DE SUPABASE ==========
const SUPABASE_URL = "https://rwfrjujetdofranpvgyj.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ3ZnJqdWpldGRvZnJhbnB2Z3lqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY1NTk3MTIsImV4cCI6MjA5MjEzNTcxMn0.UxT2aoceVQXizJ1MdkIjeCsBos5xmIWTsOXeo64VaFc";

const { createClient } = window.supabase;
const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ========== INICIALIZACIÓN DEL MAPA ==========
// Crea el mapa centrado en La Paz, Bolivia
const mapa = L.map("mapa").setView([-16.4897, -68.1193], 13);

// Carga la capa de OpenStreetMap
L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors"
}).addTo(mapa);

// Capa para agrupar marcadores (facilita su eliminación en masa)
const capaMarcadores = L.layerGroup().addTo(mapa);

// Referencias a elementos del DOM
const listaDOM = document.getElementById("lista-coordenadas");
let coordenadas = []; // Almacena las coordenadas capturadas

// ========== CAPTURA DE COORDENADAS ==========
// Al hacer clic en el mapa: crea marcador, almacena coordenadas y actualiza lista
mapa.on("click", (e) => {
  const lat = e.latlng.lat;
  const lng = e.latlng.lng;

  // Crea marcador con popup de coordenadas
  L.marker([lat, lng])
    .addTo(capaMarcadores)
    .bindPopup(`Lat: ${lat.toFixed(6)}<br>Lng: ${lng.toFixed(6)}`)
    .openPopup();

  // Almacena coordenadas en memoria
  coordenadas.push({ lat, lng });

  // Añade punto a la lista visual del panel lateral
  const li = document.createElement("li");
  li.innerHTML = `<strong>Punto ${coordenadas.length}</strong><br>Lat: ${lat.toFixed(6)}<br>Lng: ${lng.toFixed(6)}`;
  listaDOM.appendChild(li);
});

// ========== GUARDAR COORDENADAS EN BASE DE DATOS ==========
// Envía las coordenadas a Supabase
document.getElementById("btn-guardar").addEventListener("click", async () => {
  if (coordenadas.length === 0) return alert("Seleccione puntos en el mapa primero.");

  try {
    // Prepara los datos para Supabase
    const datosParaGuardar = coordenadas.map(c => ({
      latitud: c.lat,
      longitud: c.lng
    }));

    // Inserta en Supabase
    const { data, error } = await supabaseClient
      .from("puntos_geograficos")
      .insert(datosParaGuardar);

    if (error) {
      alert("Error al guardar: " + error.message);
      console.error("Error Supabase:", error);
    } else {
      alert(`✅ ${coordenadas.length} punto(s) guardado(s) exitosamente en Supabase.`);
      console.log("Datos guardados:", data);
    }
  } catch (error) {
    alert("Error de conexión: " + error.message);
    console.error("Error:", error);
  }
});

// ========== GENERAR REPORTE PDF ==========
// Crea un PDF obteniendo la lista de coordenadas directamente desde la base de datos
document.getElementById("btn-pdf").addEventListener("click", async () => {
  try {
    // 1. Consultar todos los puntos directamente a Supabase
    const { data, error } = await supabaseClient
      .from("puntos_geograficos")
      .select("*")
      .order("id", { ascending: true }); // Opcional: ordenados por ID

    if (error) {
      console.error("Error al obtener datos para el PDF:", error);
      return alert("Error al conectar con la base de datos para el PDF.");
    }

    if (!data || data.length === 0) {
      return alert("No hay puntos en la base de datos para generar el reporte.");
    }
  
    // 2. Generar el PDF con los datos obtenidos
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();
    
    // Título
    doc.setFontSize(16);
    doc.text("Reporte de Coordenadas Guardadas - SIS-747", 20, 20);
    
    // Listado
    doc.setFontSize(12);
    let posicionY = 35;
    
    data.forEach((punto, i) => {
      // Si llegamos al final de la página (aprox 280 puntos en Y), agregamos nueva página
      if (posicionY > 280) {
        doc.addPage();
        posicionY = 20; // Reiniciamos la posición Y para la nueva página
      }
      
      doc.text(`${i + 1}. ID: ${punto.id || '-'} | Lat: ${punto.latitud.toFixed(6)} | Lng: ${punto.longitud.toFixed(6)}`, 20, posicionY);
      posicionY += 10;
    });
  
    // Guardar archivo
    doc.save("Reporte_Base_Datos_SIG.pdf");
  } catch (error) {
    console.error("Error inesperado al generar PDF:", error.message);
    alert("Hubo un error al generar el PDF.");
  }
});

// ========== LIMPIAR TODOS LOS PUNTOS ==========
// Elimina todas las coordenadas, marcadores y la lista visual
document.getElementById("btn-limpiar").addEventListener("click", () => {
  if (confirm("¿Seguro que deseas borrar todos los puntos?")) {
    coordenadas = []; // Vacía datos en memoria
    capaMarcadores.clearLayers(); // Elimina marcadores del mapa
    listaDOM.innerHTML = ""; // Limpia la lista visual
  }
});

// ========== CARGAR PUNTOS EXISTENTES ==========
// Función para obtener los datos de la base de datos de Supabase y pintarlos en el mapa
async function cargarPuntos() {
  try {
    // Obtenemos los datos de la tabla "puntos_geograficos"
    const { data, error } = await supabaseClient
      .from("puntos_geograficos")
      .select("*");

    if (error) {
      console.error("Error al cargar datos de Supabase:", error);
      return;
    }

    // Si hay datos, los agregamos al mapa y a la lista
    if (data && data.length > 0) {
      data.forEach(punto => {
        // 1. Crear marcador en el mapa
        L.marker([punto.latitud, punto.longitud])
          .addTo(capaMarcadores)
          .bindPopup(`Lat: ${punto.latitud.toFixed(6)}<br>Lng: ${punto.longitud.toFixed(6)}`);

        // 2. Guardar en memoria (arreglo local)
        coordenadas.push({ lat: punto.latitud, lng: punto.longitud });

        // 3. Añadir a la lista visual de la derecha
        const li = document.createElement("li");
        li.innerHTML = `<strong>Punto ${coordenadas.length} (Guardado)</strong><br>Lat: ${punto.latitud.toFixed(6)}<br>Lng: ${punto.longitud.toFixed(6)}`;
        listaDOM.appendChild(li);
      });
      console.log(`✅ ${data.length} puntos cargados desde la base de datos.`);
    }
  } catch (error) {
    console.error("Error de conexión al cargar puntos:", error.message);
  }
}

// Ejecutar la función inmediatamente al abrir la página
cargarPuntos();