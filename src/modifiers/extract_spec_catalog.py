from pathlib import Path
import json, re, unicodedata

source = Path('attached_assets/docs/eyespiraling_boons_and_blights_spec_v3.md').read_text()
lines = source.splitlines()
rows = {'BOON': [], 'BLIGHT': []}
section = ''
roster = ''
kind = None
global_kind = None

def normalized(value):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower())

def make_id(name, boss=False):
    clean = name.strip('()[] ')
    ascii_name = unicodedata.normalize('NFKD', clean).encode('ascii', 'ignore').decode()
    ident = re.sub(r'[^A-Z0-9]+', '_', ascii_name.upper()).strip('_') or 'UNKNOWN_MODIFIER'
    ident = {'YARNBALL': 'NYA_RN_BALL', 'IMPOSTER_IM': 'IMPOSTER_IMPASTA'}.get(ident, ident)
    if boss:
        return ident + '_BOSS'
    return ident

def parse_item(line, full_text, item_kind, current_roster, current_section):
    prefix = re.search(r'^\s*- \*\*(?:(Main|Other)\s+[—-]\s+)?(.+?)\*\*', line)
    if not prefix: return None
    group = prefix.group(1) or 'Other'
    label = prefix.group(2).strip()
    token = re.search(r'`([^`]+)`', label)
    raw_name = token.group(1) if token else label
    if 'TBD' in raw_name.upper() or 'PLACEHOLDER' in raw_name.upper(): return None
    wrapped_parenthetical = raw_name.startswith('(')
    clean_name = raw_name.strip('()[] ')
    boss = current_section.startswith('4.7')
    tier_match = re.search(r'(?:Tier:\s*|\(\s*`?|\|\s*`?)(Common|Uncommon|Rare|Mythic|Legendary|Ancient)', line, re.I)
    if not tier_match: return None
    cost_match = re.search(r'Cost:\s*`?(\d+)\s*Souls', line, re.I)
    cap_match = re.search(r'Max Stack:\s*x(\d+)', line, re.I) or re.search(r'Strict `x(\d+)`', line, re.I)
    scope_match = re.search(r'Scope:\s*`?(GLOBAL|CULT_SPECIFIC|GOD_SPECIFIC|SCANNER)', line, re.I)
    scope = scope_match.group(1).upper() if scope_match else ('GLOBAL' if current_section.startswith('5.1') else 'SCANNER' if current_section.startswith('5.2') else 'GOD_SPECIFIC' if boss else 'CULT_SPECIFIC')
    details = full_text.strip()
    temporary = item_kind == 'BLIGHT' and wrapped_parenthetical
    item = {
        'id': make_id(clean_name, boss), 'name': clean_name, 'scope': scope,
        'tier': tier_match.group(1).title(), 'group': group, 'roster': current_roster,
        'stackLimit': int(cap_match.group(1)) if cap_match else (5 if tier_match.group(1).lower() == 'common' else 3),
        'kind': item_kind, 'description': details,
    }
    if item_kind == 'BOON' and cost_match: item['cost'] = int(cost_match.group(1))
    if item_kind == 'BLIGHT': item['temporary'] = temporary
    expiry = re.search(r'(?:Expiry(?: & Flat Round-Timer)? Bonus|target expiry timer)[^+\n]*\+([\d.]+)s', line, re.I)
    if expiry:
        value = float(expiry.group(1))
        if item_kind == 'BLIGHT':
            item['expiryDeltaSeconds'] = value
            item['roundTimerDeltaSeconds'] = value
        else: item['statDeltas'] = {'duplicateExpirySeconds' if item['id'] == 'TIMECUNDITY' else 'targetExpirySeconds': value}
    hitbox = re.search(r'hitbox size by `\+([\d.]+)%', details, re.I)
    if hitbox: item.setdefault('statDeltas', {})['hitboxExpansionPercent'] = float(hitbox.group(1)) / 100
    ambience = re.search(r'adds `\+([\d.]+)` ambience decoy emojis per stack', details, re.I)
    if ambience: item.setdefault('statDeltas', {})['ambientEmojis'] = float(ambience.group(1))
    return item

for index, line in enumerate(lines):
    heading = re.match(r'^#{2,3}\s+(.*)$', line)
    if heading:
        section = heading.group(1)
        if section.startswith('3.'):
            kind = 'BOON'
            roster = re.sub(r'^3\.\d+\s+', '', section).removesuffix(' Boons').strip()
        elif section.startswith('4.'):
            kind = 'BLIGHT'
            roster = re.sub(r'^4\.\d+\s+', '', section).removesuffix(' Blights').strip()
        elif section.startswith('5.1'):
            roster = 'GLOBAL'; global_kind = None
        elif section.startswith('5.2'):
            roster = 'SCANNER'; global_kind = None
        continue
    if section.startswith(('5.1', '5.2')):
        if re.match(r'^\s*- \*\*Boons:', line): global_kind = 'BOON'; continue
        if re.match(r'^\s*- \*\*Blights:', line): global_kind = 'BLIGHT'; continue
        active_kind = global_kind
    else: active_kind = kind
    if not active_kind or not re.match(r'^\s*- \*\*', line): continue
    if line.lstrip().startswith('- **What'): continue
    end = index + 1
    while end < len(lines) and not re.match(r'^(?:\s*- \*\*(?!(?:What Stacks|What Does Not Stack))|#{2,3}\s+)', lines[end]): end += 1
    item = parse_item(line, '\n'.join([line, *lines[index + 1:end]]), active_kind, roster, section)
    if item: rows[active_kind].append(item)

# Keep roster-specific and boss-bracketed entries distinct, while collapsing identical accidental repeats.
for item_type in rows:
    unique = {}
    for item in rows[item_type]: unique[item['id']] = item
    rows[item_type] = list(unique.values())

output = "import type { IModifierDefinition } from './ModifierHooks';\n\n"
output += 'export const SPEC_BOON_DEFINITIONS: readonly IModifierDefinition[] = ' + json.dumps([{k:v for k,v in item.items() if k not in ('kind', 'temporary')} for item in rows['BOON']], ensure_ascii=False, indent=2) + ';\n'
output += 'export const SPEC_BLIGHT_DEFINITIONS: readonly (IModifierDefinition & { readonly temporary?: boolean })[] = ' + json.dumps(rows['BLIGHT'], ensure_ascii=False, indent=2) + ';\n'
Path('src/modifiers/ModifierCatalogSpecData.ts').write_text(output)
print(f"extracted {len(rows['BOON'])} Boons and {len(rows['BLIGHT'])} Blights (excluding reserved slots)")
