function validLink(url: unknown) {
  if (typeof url !== 'string' || !url || url.length > 500 || /[\s\\]/.test(url)) return false;
  if (/^\/(?!\/)|^#.+/.test(url)) return true;
  try {
    const parsed = new URL(url);
    return /^https?:$/.test(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function validateDesign(design: any, link: unknown) {
  if (link != null && link !== '' && !validLink(link))
    throw new Error('Usá un enlace HTTP, HTTPS o una ruta que empiece con /.');
  if (design == null) return;
  const color = (c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  function validateRuns(runs: any, description = false) {
    if (
      !Array.isArray(runs) ||
      runs.length > 400 ||
      runs.some(
        (r: any) =>
          typeof r?.text !== 'string' ||
          !color(r.color) ||
          typeof r.bold !== 'boolean' ||
          !(description ? [16] : [16, 22, 32, 48, 64, 80]).includes(r.size),
      ) ||
      runs.map((r: any) => r.text).join('').length > 400
    )
      throw new Error('Revisá el formato del texto. El máximo es de 400 caracteres.');
  }
  validateRuns(design.runs);
  if (design.descriptionRuns !== undefined) validateRuns(design.descriptionRuns, true);
  if (
    ![design.desktop, design.mobile].every((p) => Number.isInteger(p) && p >= 0 && p <= 8) ||
    !Number.isInteger(design.shade) ||
    design.shade < 0 ||
    design.shade > 80
  )
    throw new Error('Posición u opacidad no válida.');
  if (
    !Array.isArray(design.buttons) ||
    design.buttons.length > 2 ||
    design.buttons.some(
      (b: any) =>
        typeof b?.label !== 'string' ||
        !b.label.trim() ||
        b.label.length > 36 ||
        (b.iconFile != null && (
          typeof b.iconFile.name !== 'string' || b.iconFile.name.length > 255 ||
          typeof b.iconFile.src !== 'string' || b.iconFile.src.length > 65536 ||
          !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/.test(b.iconFile.src)
        )) ||
        !validLink(b.href) ||
        !color(b.bg) ||
        !color(b.color),
    )
  )
    throw new Error('Cada botón necesita texto, colores y un enlace válido.');
  if (link && design.buttons.length) throw new Error('Usá un enlace general o botones individuales.');
}
