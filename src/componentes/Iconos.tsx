const TRAZOS = {
  inicio: 'M13 2 5 13.5h6L10 22l9-12.5h-6.2L13 2Z',
  habitos: 'M4 6.5 5.5 8 8 5M4 12.5 5.5 14 8 11M4 18.5 5.5 20 8 17M11.5 6.5H20M11.5 12.5H20M11.5 18.5H20',
  hecho: 'M5 12.5 10 17.5 19 7',
  calendario: 'M4 6.5h16V20H4zM4 11h16M8.5 3.5v5M15.5 3.5v5',
  records: 'M4 20V4M4 20h16M7.5 15.5l4-4.5 3 2.5L20 7',
  subir: 'M12 15.5V4M7 8.5 12 4l5 4.5M4 15v5h16v-5',
  ajustes: 'M4 7h9M18 7h2M4 17h2M11 17h9M13 4.5h5v5h-5zM6 14.5h5v5H6z',
  compartir: 'M12 15V3M8 6.5 12 3l4 3.5M8.5 10H5.5v11h13V10h-3',
  agregar: 'M4 4h16v16H4zM12 8v8M8 12h8',
  cerrar: 'M5 5l14 14M19 5 5 19',
  anterior: 'M15 4l-8 8 8 8',
  siguiente: 'M9 4l8 8-8 8',
}
export type NombreIcono = keyof typeof TRAZOS

export const Icono = ({ nombre }: { nombre: NombreIcono }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    <path d={TRAZOS[nombre]} />
  </svg>
)
