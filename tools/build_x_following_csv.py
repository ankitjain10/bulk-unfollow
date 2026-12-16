"""Build x_following.csv from an X/Twitter archive's data/ folder.
Usage: python3 -I build_x_following_csv.py <archive>/data <out.csv>
The archive lists followed accounts by numeric id only; handles and names come from
your own tweets/replies/retweets (mentions) where possible. The extension's "Enrich" step fills the rest."""
import csv, json, sys, re
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

data = Path(sys.argv[1]); out = Path(sys.argv[2])

def load(name):
    p = data / name
    if not p.exists(): return []
    t = p.read_text(encoding='utf-8')
    return json.loads(t[t.index('['):])

me = load('account.js')[0]['account']; my_id = me['accountId']
following = [x['following']['accountId'] for x in load('following.js')]
followers = {x['follower']['accountId'] for x in load('follower.js')}
muted = {x['muting']['accountId'] for x in load('mute.js')}
blocked = {x['blocking']['accountId'] for x in load('block.js')}

handle, name = {}, {}
stats = defaultdict(lambda: defaultdict(int)); last = {}
def touch(uid, when):
    if when and (uid not in last or when > last[uid]): last[uid] = when

for part in sorted(data.glob('tweets*.js')):
    t = part.read_text(encoding='utf-8')
    for item in json.loads(t[t.index('['):]):
        tw = item['tweet']
        when = datetime.strptime(tw['created_at'], '%a %b %d %H:%M:%S %z %Y')
        text = tw.get('full_text', '')
        rt = re.match(r'RT @(\w+):', text)
        rid = tw.get('in_reply_to_user_id_str')
        if rid and tw.get('in_reply_to_screen_name'): handle.setdefault(rid, tw['in_reply_to_screen_name'])
        for m in tw['entities'].get('user_mentions', []):
            uid = m['id_str']
            if uid in ('-1', '0', my_id): continue
            handle.setdefault(uid, m['screen_name']); name.setdefault(uid, m.get('name', ''))
            if rt and m['screen_name'].lower() == rt.group(1).lower(): stats[uid]['retweets'] += 1
            elif uid == rid: stats[uid]['replies'] += 1
            else: stats[uid]['mentions'] += 1
            touch(uid, when)
        if rid and rid != my_id and not tw['entities'].get('user_mentions'):
            stats[rid]['replies'] += 1; touch(rid, when)

for f in ('direct-messages.js', 'direct-messages-group.js'):
    for conv in load(f):
        for msg in conv['dmConversation']['messages']:
            mc = msg.get('messageCreate')
            if not mc: continue
            when = datetime.fromisoformat(mc['createdAt'].replace('Z', '+00:00'))
            ids = {mc.get('senderId'), mc.get('recipientId')} - {my_id, None}
            for uid in ids:
                stats[uid]['dms'] += 1; touch(uid, when)

def recommend(uid, s, inter):
    if uid in muted: return 'unfollow', 'You muted this account but still follow it'
    if uid in blocked: return 'unfollow', 'You blocked this account'
    if uid in followers and inter: return 'follow', 'Mutual follow and you have interacted'
    if uid in followers: return 'review', 'Follows you back; no interaction in your tweets/DMs'
    if inter >= 3: return 'follow', f'You interacted {inter} times'
    if inter: return 'review', f'Little interaction ({inter}); not a follower'
    return 'review', 'No interaction found in archive; not a follower'

cols = ['account_id','username','display_name','action','status','recommendation_reason','classification',
        'follows_you','muted','blocked','replies','mentions','retweets','dm_messages','total_interactions',
        'last_interaction','following_order','profile_url',
        # filled by the extension's Enrich step:
        'bio','followers_count','following_count','verified','protected','location','website','joined','account_state','enriched_at']
with out.open('w', newline='', encoding='utf-8') as fh:
    w = csv.writer(fh); w.writerow(cols)
    for i, uid in enumerate(following, 1):
        s = stats.get(uid, {})
        inter = sum(s.values()) if s else 0
        action, why = recommend(uid, s, inter)
        h = handle.get(uid, '')
        w.writerow([uid, h, name.get(uid, ''), action, 'following', why, '',
                    'yes' if uid in followers else 'no', 'yes' if uid in muted else 'no', 'yes' if uid in blocked else 'no',
                    s.get('replies', 0), s.get('mentions', 0), s.get('retweets', 0), s.get('dms', 0), inter,
                    last[uid].astimezone(timezone.utc).strftime('%Y-%m-%d') if uid in last else '', i,
                    f'https://x.com/{h}' if h else f'https://x.com/i/user/{uid}'] + [''] * 8)

from collections import Counter
rows = list(csv.DictReader(out.open(encoding='utf-8')))
print('rows', len(rows), '| with handle', sum(1 for r in rows if r['username']),
      '| follows_you', sum(r['follows_you']=='yes' for r in rows), '| muted', sum(r['muted']=='yes' for r in rows),
      '| interacted', sum(int(r['total_interactions'])>0 for r in rows))
print(Counter(r['action'] for r in rows))
