// Screen color values for the Beijing rail line identifiers.
const palette = [
  ['1号线', '#A4343A'], ['2号线', '#004B87'], ['3号线', '#C9102E'],
  ['4号线', '#008C95'], ['5号线', '#AA0061'], ['6号线', '#B58500'],
  ['7号线', '#FFC56E'], ['8号线', '#008C6A'], ['9号线', '#97C000'],
  ['10号线', '#0092BC'], ['11号线', '#ED796B'], ['12号线', '#B16B09'],
  ['13号线', '#F4DA40'], ['14号线', '#C8A5A0'], ['15号线', '#653279'],
  ['16号线', '#6BA539'], ['17号线', '#3FA7A7'], ['18号线', '#685BC6'],
  ['19号线', '#DD9BDF'], ['八通线', '#A4343A'], ['大兴线', '#008C95'],
  ['亦庄线', '#D0006F'], ['房山线', '#D86018'], ['昌平线', '#C881AF'],
  ['燕房线', '#D86018'], ['S1线', '#9E652E'], ['西郊线', '#D22630'],
  ['首都机场线', '#A192B2'], ['大兴机场线', '#0047BB'], ['亦庄T1线', '#BA0F1E']
]

export const lines = palette.map(([name, color]) => {
  const rgb = color.slice(1).match(/../g).map(hex => parseInt(hex, 16) / 255)
  const light = rgb.map(value => value <= 0.04045
    ? value / 12.92
    : ((value + 0.055) / 1.055) ** 2.4)
  const luminance = light[0] * 0.2126 + light[1] * 0.7152 + light[2] * 0.0722
  return { name, color, ink: luminance > 0.179 ? '#000000' : '#FFFFFF' }
})
