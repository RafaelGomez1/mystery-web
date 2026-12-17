/** Which version is playing. Each part has its own switch, so "Medir piezas" can put one back and prove it alone. */
export const TODAY = { texto: 'hoy', sombra: 'hoy', papel: 'hoy', tirar: 'hoy', capas: 'hoy' }
export const LIGHT = { texto: 'ligero', sombra: 'ligera', papel: 'ligero', tirar: 'bola', capas: 'propias' }
/** Version 2, as the LG measured it on 2026-12-17. */
export const BEFORE = { ...LIGHT, capas: 'hoy' }
export const now = { look: LIGHT }
