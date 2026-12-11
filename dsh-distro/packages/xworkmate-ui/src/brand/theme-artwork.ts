// Each cover has its own silhouette and visual hierarchy. Keep screen labels in HTML,
// so the vector remains legible at thumbnail scale and needs no fonts or remote assets.
function cover(scene: string, art: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180" data-scene="${scene}">${art}</svg>`
  const bytes = new TextEncoder().encode(svg)
  return `data:image/svg+xml;base64,${btoa(String.fromCharCode(...bytes))}`
}

const COVER_ART = {
  'minimal-work': ['workspace', `
<rect width="360" height="180" fill="#E7EDF5"/>
<rect x="30" y="22" width="300" height="142" rx="11" fill="#657FA2" opacity=".12"/>
<rect x="30" y="17" width="300" height="142" rx="11" fill="#FFFFFF" stroke="#C1CBD9"/>
<path d="M41 18h49v140H41a10 10 0 0 1-10-10V28a10 10 0 0 1 10-10Z" fill="#F2F5FA"/>
<path d="M90 18v140m186-140v140M90 43h240" stroke="#D9E1EB"/>
<rect x="44" y="33" width="24" height="6" rx="3" fill="#627791"/>
<rect x="40" y="54" width="42" height="14" rx="4" fill="#DCE8F7"/>
<path d="M48 61h23M48 80h22m-22 13h27m-27 13h16" stroke="#8FA1B7" stroke-width="3" stroke-linecap="round"/>
<path d="M111 66h74m-74 14h123m-123 10h108m-108 10h82" stroke="#A4B1C0" stroke-width="3" stroke-linecap="round"/>
<path d="M111 65h60" stroke="#304760" stroke-width="5" stroke-linecap="round"/>
<rect x="107" y="117" width="151" height="23" rx="7" fill="#FBFCFE" stroke="#D9E1EB"/>
<circle cx="245" cy="128.5" r="6" fill="#0B57D0"/>
<path d="M290 60h23m-23 14h18m-18 11h24m-24 29h19" stroke="#A4B1C0" stroke-width="3" stroke-linecap="round"/>`],
  'codex-style': ['terminal', `
<defs><pattern id="grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0v16" fill="none" stroke="#23282E"/></pattern></defs>
<rect width="360" height="180" fill="#090A0D"/>
<rect width="360" height="180" fill="url(#grid)"/>
<rect x="27" y="17" width="306" height="146" rx="7" fill="#181A20" stroke="#404650"/>
<path d="M28 39h304M92 40v122m0-44h240" stroke="#3A414B"/>
<circle cx="41" cy="28" r="3" fill="#10A37F"/>
<path d="M51 28h34m186 0h7m7 0h7m8 0h16M40 51h27m-23 15h31m-31 13h23m-23 13h27" stroke="#7B8797" stroke-width="3" stroke-linecap="round"/>
<path d="M106 52h7m-7 13h7m-7 13h7m-7 13h7m-7 13h7" stroke="#697381" stroke-width="3"/>
<rect x="119" y="71" width="194" height="13" rx="2" fill="#3A242F"/>
<rect x="119" y="85" width="194" height="13" rx="2" fill="#183832"/>
<path d="M125 78h8m6 0h88" stroke="#FF9C9D" stroke-width="3" stroke-linecap="round"/>
<path d="M125 92h8m-4-4v8m10-4h126m-139 42 6 5-6 5m13 0h9" stroke="#70E4BE" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M125 52h36m10 0h63m-100 13h39m8 0h88m-143 39h34m10 0h43" stroke="#A3A8D8" stroke-width="3" stroke-linecap="round"/>
<rect x="154" y="136" width="28" height="5" rx="1" fill="#10A37F"/>
<circle cx="318" cy="147" r="3.5" fill="#10A37F"/>`],
  'platform-auto': ['adaptive', `
<defs><radialGradient id="halo"><stop stop-color="#314B78"/><stop offset="1" stop-color="#152037"/></radialGradient><linearGradient id="prism" x2="1" y2="1"><stop stop-color="#C3DEFF"/><stop offset="1" stop-color="#83EDCA"/></linearGradient></defs>
<rect width="360" height="180" fill="url(#halo)"/>
<circle cx="180" cy="90" r="68" fill="none" stroke="#6485A8" stroke-dasharray="2 5"/>
<path d="m107 49 73 41 81-40M96 133l84-43 84 44" fill="none" stroke="#7DA9D4" stroke-width="1.5"/>
<g fill="#243C5A" stroke="#A8CCF5" stroke-width="1.5">
<rect x="55" y="26" width="61" height="37" rx="5"/><path d="M50 69h71" stroke-linecap="round" stroke-width="3"/>
<rect x="248" y="25" width="39" height="52" rx="6"/><rect x="257" y="112" width="30" height="45" rx="7"/>
<rect x="51" y="110" width="67" height="44" rx="6"/>
</g>
<path d="M58 120h52m145-2h-6m24-86h-10m-3 117h22" stroke="#A8CCF5" stroke-width="2" stroke-linecap="round"/>
<path d="m180 49 43 25v42l-43 25-43-25V74Z" fill="#233955" stroke="#92C8E1"/>
<path d="m180 52 40 23-40 23-40-23Z" fill="url(#prism)"/>
<path d="m140 79 37 22v35l-37-21Z" fill="#538FCD"/>
<path d="m183 101 37-22v36l-37 21Z" fill="#398D88"/>
<path d="M176 67h13l-4-4m0 13h-13l4 4" fill="none" stroke="#234B62" stroke-width="2" stroke-linecap="round"/>`],
  'google-material': ['tonal', `
<rect width="360" height="180" fill="#DCE9FD"/>
<rect x="28" y="19" width="304" height="142" rx="19" fill="#F8FAFD"/>
<rect x="47" y="36" width="14" height="14" rx="5" fill="#4285F4"/>
<circle cx="66" cy="39" r="3" fill="#E9903C"/>
<circle cx="67" cy="46" r="3" fill="#2D9863"/>
<rect x="75" y="39" width="36" height="7" rx="3.5" fill="#405775"/>
<rect x="42" y="60" width="87" height="20" rx="10" fill="#D3E3FD"/>
<circle cx="55" cy="70" r="4" fill="#0B57D0"/>
<path d="M65 70h43M50 94h53m-53 15h41m-41 15h51" stroke="#7D90A9" stroke-width="4" stroke-linecap="round"/>
<rect x="139" y="34" width="177" height="33" rx="16.5" fill="#E9F0FB"/>
<path d="M154 50h66" stroke="#526A88" stroke-width="4" stroke-linecap="round"/>
<rect x="139" y="77" width="105" height="69" rx="16" fill="#D5E4FC"/>
<rect x="252" y="77" width="64" height="69" rx="16" fill="#DDEFE8"/>
<path d="M151 94h62m-62 10h46m115-7h-45m36 10h-36" stroke="#6C8CA5" stroke-width="3.5" stroke-linecap="round"/>
<rect x="152" y="117" width="57" height="16" rx="8" fill="#0B57D0"/>`],
  'windows-fluent': ['mica', `
<defs><linearGradient id="mica" x2="1" y2="1"><stop stop-color="#C9DDF5"/><stop offset=".52" stop-color="#EAF0F6"/><stop offset="1" stop-color="#E3DFF2"/></linearGradient></defs>
<rect width="360" height="180" fill="url(#mica)"/>
<path d="M0 142 260 0h65L0 171Z" fill="#FAFCFF" opacity=".48"/>
<rect x="32" y="19" width="296" height="143" rx="8" fill="#F1F5F9" stroke="#A4B1C3"/>
<path d="M38 21h284M33 42h294m-211 0v118" stroke="#FFFFFF"/>
<path d="M273 31h8m9-4h7v7h-7Zm18 0 7 7m0-7-7 7" stroke="#536278" stroke-width="1.3" fill="none"/>
<rect x="43" y="50" width="65" height="17" rx="4" fill="#DCEEFF"/>
<rect x="45" y="54" width="3" height="9" rx="1.5" fill="#0067C0"/>
<path d="M56 58h32M48 80h46m-46 13h42m-42 13h34" stroke="#78889D" stroke-width="3" stroke-linecap="round"/>
<rect x="126" y="51" width="190" height="40" rx="5" fill="#FFFFFF" stroke="#D6E0EB"/>
<rect x="126" y="99" width="92" height="44" rx="5" fill="#FFFFFF" stroke="#D6E0EB"/>
<rect x="225" y="99" width="91" height="44" rx="5" fill="#FFFFFF" stroke="#D6E0EB"/>
<path d="M138 64h73m-73 10h96m-96 38h52m-52 10h61m38-10h55m-55 10h35" stroke="#7F92A8" stroke-width="3" stroke-linecap="round"/>
<rect x="275" y="62" width="28" height="15" rx="3" fill="#0067C0"/>`],
  'macos-native': ['aqua', `
<defs><linearGradient id="wallpaper" x2="1" y2="1"><stop stop-color="#92A9D5"/><stop offset=".58" stop-color="#D6D8EC"/><stop offset="1" stop-color="#ACBFF0"/></linearGradient><linearGradient id="sidebar" x2="1" y2="1"><stop stop-color="#F6F8FF" stop-opacity=".92"/><stop offset="1" stop-color="#D8E4FF" stop-opacity=".76"/></linearGradient></defs>
<rect width="360" height="180" fill="url(#wallpaper)"/>
<path d="M0 135Q108 22 221 83T360 51v129H0Z" fill="#C9B8D9" opacity=".73"/>
<rect x="34" y="24" width="292" height="135" rx="13" fill="#3A5480" opacity=".21"/>
<rect x="34" y="18" width="292" height="135" rx="13" fill="#FAFBFF" stroke="#7889AC"/>
<path d="M47 19h69v133H47a12 12 0 0 1-12-12V31a12 12 0 0 1 12-12Z" fill="url(#sidebar)"/>
<path d="M116 19v133m0-111h209" stroke="#CDD5E4"/>
<circle cx="49" cy="32" r="4" fill="#ED635C"/><circle cx="61" cy="32" r="4" fill="#E7AA35"/><circle cx="73" cy="32" r="4" fill="#53B85A"/>
<rect x="43" y="51" width="64" height="16" rx="5" fill="#BDDAFD"/>
<path d="M52 59h43M51 80h43m-43 14h37m-37 14h32" stroke="#627897" stroke-width="3" stroke-linecap="round"/>
<path d="M134 32h38m-35 28h82m-82 14h130m-130 11h113" stroke="#8797AF" stroke-width="3" stroke-linecap="round"/>
<rect x="133" y="104" width="174" height="29" rx="9" fill="#FFFFFF" stroke="#D2DBE9"/>
<circle cx="291" cy="118.5" r="7" fill="#007AFF"/>`],
  'ios-glass': ['glass', `
<defs><linearGradient id="aurora" x2="1" y2="1"><stop stop-color="#87ACF4"/><stop offset=".47" stop-color="#C5CEF8"/><stop offset="1" stop-color="#C7E6FD"/></linearGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#FFFFFF" stop-opacity=".84"/><stop offset="1" stop-color="#E5EFFF" stop-opacity=".36"/></linearGradient></defs>
<rect width="360" height="180" fill="url(#aurora)"/>
<path d="M0 138Q65 5 174 54T360 24v156H0Z" fill="#EBDBF9" opacity=".65"/>
<path d="M0 168q117-96 224-36t136-21v69H0Z" fill="#9BD8FA" opacity=".78"/>
<g transform="rotate(-12 112 82)"><rect x="68" y="28" width="99" height="96" rx="24" fill="url(#glass)" stroke="#FFFFFF"/><path d="M86 60h46m-46 13h57" stroke="#6885AE" stroke-width="4" stroke-linecap="round"/></g>
<g transform="rotate(10 237 83)"><rect x="183" y="35" width="125" height="101" rx="25" fill="url(#glass)" stroke="#F8FCFF"/><circle cx="207" cy="62" r="10" fill="#8DB9F1"/><path d="M225 62h59m-84 22h74m-74 12h64" stroke="#7691B6" stroke-width="4" stroke-linecap="round"/></g>
<rect x="109" y="119" width="146" height="36" rx="18" fill="#4E6FAD" opacity=".15" transform="translate(0 5)"/>
<rect x="109" y="119" width="146" height="36" rx="18" fill="url(#glass)" stroke="#FFFFFF" stroke-width="1.5"/>
<path d="M124 137h66" stroke="#7896BB" stroke-width="4" stroke-linecap="round"/>
<circle cx="237" cy="137" r="10" fill="#007AFF"/><path d="M237 142v-10m-4 4 4-4 4 4" stroke="#FFF" fill="none" stroke-linecap="round"/>`],
  'android-material': ['dynamic', `
<rect width="360" height="180" fill="#D9EAE1"/>
<circle cx="272" cy="31" r="76" fill="#C5E0D0"/>
<circle cx="68" cy="149" r="69" fill="#E9F3EA"/>
<rect x="112" y="-10" width="136" height="205" rx="33" fill="#294A3C"/>
<rect x="117" y="-5" width="126" height="195" rx="29" fill="#F7FAF7"/>
<rect x="166" y="12" width="28" height="5" rx="2.5" fill="#355848"/>
<rect x="128" y="29" width="104" height="48" rx="18" fill="#BBE8D2"/>
<circle cx="148" cy="51" r="9" fill="#006C4C"/>
<path d="M163 48h49m-49 9h39" stroke="#3F715A" stroke-width="4" stroke-linecap="round"/>
<rect x="128" y="84" width="48" height="39" rx="15" fill="#DCEBE1"/>
<rect x="183" y="84" width="49" height="39" rx="15" fill="#CFE4D6"/>
<rect x="133" y="137" width="94" height="22" rx="11" fill="#006C4C"/>
<path d="M155 148h48M166 170h29" stroke="#F2FFF6" stroke-width="3" stroke-linecap="round"/>
<path d="M61 79h32m174 38h33" stroke="#77AB92" stroke-width="2"/>
<circle cx="56" cy="79" r="5" fill="#006C4C"/><circle cx="305" cy="117" r="5" fill="#6BB892"/>`],
} as const

export function buildCuratedCover(id: keyof typeof COVER_ART): string {
  const [scene, art] = COVER_ART[id]
  return cover(scene, art)
}

export function buildCustomCover(accent: string): string {
  // Only a literal color can enter SVG markup. The JSON token payload is kept separate.
  const tint = /^#[\da-f]{3,8}$/i.test(accent) ? accent : '#0B57D0'
  return cover('custom', `
<rect width="360" height="180" fill="#E8EDF5"/>
<rect x="44" y="29" width="272" height="122" rx="15" fill="#FAFCFF" stroke="#AFBDCE"/>
<rect x="64" y="49" width="76" height="82" rx="8" fill="${tint}"/>
<path d="M162 62h110m-110 24h89m-89 22h100" stroke="#75859E" stroke-width="5" stroke-linecap="round"/>
<circle cx="284" cy="121" r="10" fill="${tint}"/>`)
}
