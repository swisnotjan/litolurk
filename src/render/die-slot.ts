export function diceSlot(label: string, size: 'large' | 'small' = 'large'): string {
  const alt = label.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  return `<span class="throw-slot${size === 'small' ? ' throw-slot-small' : ''}" role="img" aria-label="${alt}"></span>`
}


