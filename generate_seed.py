from datetime import datetime, timedelta
import random

random.seed(42)

staff = ['Jana', 'Petr', 'Michaela']
# Zakaznici kteri prestali chodit (posled navsteva pred vice nez 14 dny)
inactive_customers = ['34521', '56234', '78912', '11234', '43678']

customers = [
    ('12847', 'Tomáš Novák',        'tomas.novak@gmail.com'),
    ('23891', 'Jana Svobodová',     'jana.svobodova@email.cz'),
    ('34521', 'Martin Kovář',       None),
    ('45673', 'Lucie Černá',        'lucie.cerna@seznam.cz'),
    ('56234', 'Pavel Procházka',    None),
    ('67845', 'Markéta Horáková',   'marketa.horakova@gmail.com'),
    ('78912', 'Ondřej Krejčí',      None),
    ('89234', 'Eva Dvořáková',      'eva.dvorakova@gmail.com'),
    ('91847', 'Jakub Blažek',       None),
    ('11234', 'Petra Marková',      'petra.markova@email.cz'),
    ('22567', 'Michal Šimánek',     None),
    ('33891', 'Tereza Pokorná',     'tereza.pokorna@seznam.cz'),
    ('44123', 'David Veselý',       None),
    ('55678', 'Barbora Nováková',   'barbora.novakova@gmail.com'),
    ('66234', 'Radek Fiala',        None),
    ('77891', 'Simona Blahová',     'simona.blahova@email.cz'),
    ('88345', 'Lukáš Horák',        None),
    ('99012', 'Kateřina Nová',      'katerina.nova@gmail.com'),
    ('10567', 'Jiří Kratochvíl',    None),
    ('21834', 'Alena Kopecká',      'alena.kopecka@seznam.cz'),
    ('32156', 'Petr Šťastný',       'petr.stastny@gmail.com'),
    ('43678', 'Veronika Malá',      None),
    ('54290', 'Roman Čech',         None),
    ('65812', 'Zuzana Procházková', 'zuzana.prochazkova@email.cz'),
    ('76534', 'Adam Kříž',          None),
    ('87256', 'Lenka Marešová',     'lenka.maresova@gmail.com'),
    ('98678', 'Filip Doležal',      None),
    ('13490', 'Monika Červenková',  'monika.cervenkova@email.cz'),
    ('24912', 'Stanislav Ryba',     None),
    ('35234', 'Hana Vávrová',       'hana.vavrova@seznam.cz'),
    ('46756', 'Tomáš Pospíšil',     None),
    ('57178', 'Ivana Horáčková',    'ivana.horacková@gmail.com'),
    ('68590', 'Karel Marek',        None),
    ('79012', 'Dagmar Součková',    'dagmar.souckova@email.cz'),
    ('80434', 'Miroslav Blaha',     None),
]

start_date = datetime(2026, 6, 14)
end_date   = datetime(2026, 7, 19, 23, 59)

time_slots = [
    (10, 11), (11, 12), (12, 13), (13, 14),
    (14, 16), (16, 18), (18, 20), (20, 22)
]

def rand_time(day, hour_start, hour_end):
    h = random.randint(hour_start, hour_end - 1)
    m = random.randint(0, 59)
    s = random.randint(0, 59)
    return day.replace(hour=h, minute=m, second=s)

points = {c[0]: 0 for c in customers}
log_entries = []
card_created = {}

for i, (cid, name, email) in enumerate(customers):
    days_offset = int(i * (35 / len(customers)))
    card_created[cid] = start_date + timedelta(days=days_offset)

current = start_date
while current <= end_date:
    n = random.randint(15, 25)
    available = [c for c in customers if card_created[c[0]] <= current]
    if not available:
        current += timedelta(days=1)
        continue

    picks = random.choices(available, k=n)
    used_today = set()
    for c in picks:
        cid = c[0]
        if cid in used_today:
            continue
        used_today.add(cid)
        slot = random.choice(time_slots)
        t = rand_time(current, slot[0], slot[1])
        s = random.choice(staff)
        # Zakaznici kteri prestali chodit nemaji zaznamy po 3. tyden
        if cid in inactive_customers and current > start_date + timedelta(days=14):
            continue
        log_entries.append((cid, t, 'ADD_POINT'))
        points[cid] += 1
        if points[cid] == 5:
            claim_t = t + timedelta(seconds=60)
            log_entries.append((cid, claim_t, 'REWARD_CLAIMED'))
            points[cid] = 0

    current += timedelta(days=1)

# Podezrela aktivita - nekteri zakaznici dostali 4+ body za jeden den
suspicious_days = [
    (datetime(2026, 6, 25), '12847'),
    (datetime(2026, 7, 3),  '89234'),
    (datetime(2026, 7, 10), '67845'),
    (datetime(2026, 7, 15), '99012'),
]
for day, cid in suspicious_days:
    for i in range(4):
        t = day.replace(hour=13, minute=i*10, second=0)
        log_entries.append((cid, t, 'ADD_POINT'))
        points[cid] += 1
        if points[cid] == 5:
            log_entries.append((cid, t + timedelta(seconds=60), 'REWARD_CLAIMED'))
            points[cid] = 0

log_entries.sort(key=lambda x: x[1])

lines = []
lines.append("-- ================================================")
lines.append("-- STAMPIFY - Realisticka testovaci data (5 tydnu)")
lines.append("-- ================================================")
lines.append("")
lines.append("-- 1. DULEZITE: Vypnuti RLS - bez toho se data nezobrazuji!")
lines.append("ALTER TABLE cards DISABLE ROW LEVEL SECURITY;")
lines.append("ALTER TABLE points_log DISABLE ROW LEVEL SECURITY;")
lines.append("ALTER TABLE campaigns DISABLE ROW LEVEL SECURITY;")
lines.append("")
lines.append("-- 2. Smazani starych dat")
lines.append("TRUNCATE TABLE points_log, campaigns, cards CASCADE;")
lines.append("")
lines.append("-- 3. Zakaznici")
for (cid, name, email) in customers:
    reg = card_created[cid]
    email_val = "'{}'".format(email) if email else "NULL"
    pts = points[cid]
    name_safe = name.replace("'", "''")
    lines.append("INSERT INTO cards (id, customer_name, customer_email, points, created_at) VALUES ('{}', '{}', {}, {}, '{}');".format(
        cid, name_safe, email_val, pts, reg.strftime('%Y-%m-%d %H:%M:%S')))

lines.append("")
lines.append("-- 3. Historie bodu ({} zaznamu)".format(len(log_entries)))
for (cid, t, s) in log_entries:
    lines.append("INSERT INTO points_log (card_id, earned_at, staff_id) VALUES ('{}', '{}', '{}');".format(
        cid, t.strftime('%Y-%m-%d %H:%M:%S'), s))

sql = "\n".join(lines)
with open('/Users/filip/Documents/karticky/seed_data.sql', 'w', encoding='utf-8') as f:
    f.write(sql)

print("Vygenerovano {} zaznamu pro {} zakazniku".format(len(log_entries), len(customers)))
print("Odmeny vyplaceny: {}x".format(sum(1 for e in log_entries if e[2] == 'REWARD_CLAIMED')))
