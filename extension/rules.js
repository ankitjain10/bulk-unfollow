// Bulk Unfollow - local categorizer (no AI). Gives every account ONE main category from the taxonomy below,
// using keyword rules over handle, name and bio, plus signals from your archive. Edit freely, then press ↻
// on the extension card. Order matters: the first rule that matches wins.
'use strict';

// Taxonomy shown in the picker: [group, description, [categories...]].
const TAXONOMY = [
  ['News & public life', 'Who shapes the headlines', ['Politics & politicians', 'News outlets', 'Journalists & anchors', 'Government & officials', 'Activism & causes', 'World affairs & defence']],
  ['Entertainment', 'Film, TV and music', ['Indian film actors', 'International celebrities', 'Music & singers', 'TV shows & hosts', 'Movie & OTT pages', 'Comedy & stand-up', 'Fan accounts']],
  ['Sports', 'Teams, players and fan pages', ['Cricket', 'Football', 'Other sports & athletes', 'Esports & gaming']],
  ['Internet culture', 'Made to go viral', ['Memes', 'Viral videos', 'Parody & satire', 'Cute animals', 'Bots & automated']],
  ['Adult', 'Grown-up content', ['Adult / NSFW', 'Glamour & thirst pages']],
  ['Technology', 'Tools, gadgets and code', ['AI & AI influencers', 'Software developers', 'Gadgets & reviews', 'Crypto & Web3', 'Tech companies']],
  ['Business & money', 'Companies and investing', ['Founders & startups', 'Investing & markets', 'Trading tips & finfluencers', 'Brands & companies', 'Real estate']],
  ['Lifestyle', 'Everyday interests', ['Food & cooking', 'Travel', 'Fashion & beauty', 'Fitness & health', 'Home & gardening', 'Parenting', 'Cars & bikes']],
  ['Mind & belief', 'Advice and inner life', ['Motivation & self-help', 'Astrology & spiritual', 'Religion', 'Dating & relationships']],
  ['Knowledge & arts', 'Learning and making', ['Science & space', 'History', 'Education & exams', 'Books & writers', 'Art & photography']],
  ['Account status', 'Accounts you may not need', ['Muted or blocked by you', 'Suspended or withheld', 'Inactive for a year or more']],
  ['Mutuals', 'They follow you back. Only unfollowed if you pick this group', ['Mutual follows']],
  ['Unsorted', 'No rule matched. Look before you pick', ['No category matched']],
];

// Keyword rules: checked top to bottom, first match wins. Specific topics come before broad ones
// (e.g. "cricket" before "sports", "AI" before "developer"). Words match whole words, any case.
const RULES = [
  ['Adult / NSFW', ['nsfw', '18+', '🔞', 'onlyfans', 'xxx', 'hotwife', 'porn', 'adult content', 'spicy content', 'unlocked photos', 'fansly']],
  ['Glamour & thirst pages', ['pretty girls', 'prettiest girls', 'beautiful women', 'women are art', 'hot girls', 'bikini', 'babes', 'backup account', 'girls world', 'thirst']],
  ['Bots & automated', ['bot', 'automated', 'auto tweets', 'screenshot bot', 'alerts based on']],
  ['Parody & satire', ['parody', 'satire', 'satirical', 'fictitious', 'not the real', 'fake news source']],
  ['Memes', ['meme', 'memes', 'shitpost', 'shitposting', 'humor', 'humour', 'jokes', 'funny', 'lol', 'laugh', 'bakchodi', 'troll']],
  ['Viral videos', ['viral', 'videos', 'clips', 'reels', 'footage', 'crazy videos', 'dm for promo', 'dm for promotion', 'dm for credit', 'dm for credits', 'submit clips', 'scroll-worthy', 'daily dose', 'not impersonating']],
  ['Cute animals', ['dog', 'dogs', 'cat', 'cats', 'puppy', 'kitten', 'animals', 'animal videos', 'pets', 'wildlife']],
  ['Fan accounts', ['fan account', 'fan page', 'fanclub', 'fan club', 'not affiliated']],
  ['Cricket', ['cricket', 'cricketer', 'ipl', 'bcci', 'test cricket', 'odi', 't20', 'wicket', 'rcb', 'csk', 'क्रिकेट']],
  ['Football', ['football', 'footballer', 'soccer', 'premier league', 'la liga', 'uefa', 'fifa', 'arsenal', 'manutd', 'chelsea', 'barcelona', 'real madrid']],
  ['Esports & gaming', ['gaming', 'gamer', 'esports', 'twitch', 'streamer', 'playstation', 'xbox', 'bgmi', 'pubg', 'valorant']],
  ['Other sports & athletes', ['athlete', 'olympian', 'olympic', 'badminton', 'tennis', 'hockey', 'kabaddi', 'boxing', 'wrestling', 'f1', 'formula 1', 'chess', 'shooter', 'sports']],
  ['Crypto & Web3', ['crypto', 'bitcoin', 'btc', 'ethereum', 'eth', 'web3', 'nft', 'nfts', 'blockchain', 'defi', 'memecoin', 'memecoins', 'litecoin', 'xrp']],
  ['AI & AI influencers', ['ai', 'a.i.', 'artificial intelligence', 'gen ai', 'genai', 'llm', 'llms', 'chatgpt', 'gpt', 'agi', 'prompt', 'prompts', 'ai tools', 'ai news', 'machine learning', 'deep learning']],
  ['Software developers', ['android', 'kotlin', 'jetpack', 'compose', 'developer', 'developers', 'engineer', 'engineering', 'software', 'programming', 'programmer',
      'coding', 'code', 'coder', 'gde', 'devrel', 'ios', 'swift', 'flutter', 'java', 'javascript', 'react', 'python', 'open source', 'opensource', 'cto', 'backend', 'frontend', 'full stack', 'devops']],
  ['Gadgets & reviews', ['gadgets', 'gadget', 'tech reviews', 'unboxing', 'smartphone', 'smartphones', 'i review technology', 'tech youtuber', 'tech content creator', 'geek']],
  ['Tech companies', ['the official ide', 'machine learning library', 'developers experts', 'for developers', 'tech news', 'technology news', 'hacker news']],
  ['Trading tips & finfluencers', ['trader', 'trading', 'intraday', 'option seller', 'options', 'f&o', 'technical analysis', 'price action', 'charts', 'swing trade', 'research analyst', 'financial freedom', 'passive income', 'make money']],
  ['Investing & markets', ['investor', 'investing', 'investment', 'investments', 'equity', 'stocks', 'stock market', 'markets', 'mutual fund', 'mutual funds', 'ipo', 'ipos', 'wealth', 'portfolio', 'personal finance', 'chartered accountant', 'economist', 'economics', 'finance']],
  ['Founders & startups', ['founder', 'co-founder', 'cofounder', 'ceo', 'startup', 'startups', 'entrepreneur', 'vc', 'venture', 'chairman', 'building', 'indie hacker', 'bootstrapped']],
  ['Real estate', ['real estate', 'realty', 'property', 'properties', 'homes for sale', 'villas', 'holiday rentals', 'apartments']],
  ['Brands & companies', ['official twitter', 'official x', 'brand', 'store', 'shop', 'customer care', 'customer support', 'download the app', 'download on', 'available on android', 'e-commerce',
      'delivery', 'insurance', 'bank', 'company', 'we help', 'our products', 'promo code']],
  ['Politics & politicians', ['politics', 'political', 'politician', 'mp', 'mla', 'bjp', 'inc', 'congress', 'aap', 'tmc', 'samajwadi', 'shiv sena', 'karyakarta', 'lok sabha', 'rajya sabha',
      'parliament', 'election', 'chief minister', 'senator', 'congresswoman', 'congressman', 'president', 'prime minister', 'राजनीति', 'सांसद', 'विधायक']],
  ['Government & officials', ['government', 'govt', 'ministry', 'minister', 'मंत्री', 'official spokesperson', 'district magistrate', 'collector', 'commissioner', 'ias', 'ips', 'ifs', 'irs',
      'police', 'municipal', 'authority', 'rashtrapati', 'pmo', 'department', 'mygov', 'digital india']],
  ['World affairs & defence', ['army', 'navy', 'air force', 'defence', 'defense', 'military', 'idf', 'geopolitics', 'geopolitical', 'foreign affairs', 'diplomat', 'ambassador', 'embassy', 'war', 'national security', 'veteran']],
  ['Journalists & anchors', ['journalist', 'anchor', 'editor', 'reporter', 'columnist', 'correspondent', 'news anchor', 'managing editor', 'पत्रकार', 'media professional', 'broadcast']],
  ['News outlets', ['news', 'breaking news', 'latest news', 'newspaper', 'news agency', 'news channel', 'headlines', 'fact checker', 'fact-check']],
  ['Activism & causes', ['activist', 'activism', 'human rights', 'women\'s rights', 'climate', 'environmentalist', 'ngo', 'nonprofit', 'non-profit', 'humanitarian', 'social worker', 'justice']],
  ['Comedy & stand-up', ['comedian', 'stand-up', 'standup', 'comic', 'comedy']],
  ['TV shows & hosts', ['tv show', 'television host', 'talk show', 'late show', 'host of', 'streaming now', 'the office', 'peacock', 'tv host']],
  ['Movie & OTT pages', ['movies', 'movie', 'cinema', 'film', 'films', 'box office', 'boxoffice', 'web series', 'ott', 'reviews', 'trailer', 'netflix', 'prime video', 'bollywood news']],
  ['Music & singers', ['singer', 'musician', 'music', 'rapper', 'composer', 'band', 'songwriter', 'dj', 'playback', 'concert']],
  ['Indian film actors', ['actor', 'actress', 'अभिनेता', 'अभिनेत्री', 'bollywood', 'tollywood', 'kollywood', 'telugu cinema', 'tamil cinema', 'film actor']],
  ['International celebrities', ['hollywood', 'grammy', 'oscar', 'emmy', 'celebrity', 'superstar', 'skims']],
  ['Food & cooking', ['food', 'foodie', 'chef', 'cooking', 'recipes', 'recipe', 'restaurant', 'kitchen', 'baking', 'cuisine', 'masterchef', 'rasoi']],
  ['Travel', ['travel', 'traveller', 'traveler', 'trips', 'trip', 'backpacking', 'itinerary', 'itineraries', 'wanderer', 'nomad', 'explore the world', 'visa', 'flight deals', 'homestays']],
  ['Fashion & beauty', ['fashion', 'beauty', 'makeup', 'skincare', 'style', 'model', 'modelling', 'outfit', 'lifestyle blogger']],
  ['Fitness & health', ['fitness', 'gym', 'workout', 'health', 'healthy', 'doctor', 'dr', 'physician', 'dietitian', 'nutrition', 'nutritionist', 'medicine', 'surgeon', 'runner', 'marathon', 'yoga', 'calisthenics', 'ivf', 'gynaecologist', 'paediatrician']],
  ['Home & gardening', ['gardening', 'garden', 'gardener', 'plants', 'plant', 'home decor', 'interiors', 'interior design', 'architecture', 'homes']],
  ['Parenting', ['mom', 'mother', 'dad', 'father', 'parenting', 'toddler', 'mommy', 'mum', 'kids']],
  ['Cars & bikes', ['cars', 'car', 'bikes', 'bike', 'auto', 'automobile', 'automotive', 'motorsport', 'ev', 'electric vehicles', 'teambhp', 'auto enthusiast']],
  ['Dating & relationships', ['dating', 'relationship', 'relationships', 'love', 'nice guy', 'romance', 'couples']],
  ['Astrology & spiritual', ['astrology', 'astrologer', 'tarot', 'horoscope', 'numerology', 'psychic', 'manifestation', 'manifest', 'spiritual', 'spirituality', 'healing', 'energy healer']],
  ['Religion', ['hindu', 'muslim', 'christian', 'jain', 'jainism', 'sikh', 'buddhist', 'god', 'temple', 'church', 'mandir', 'dharma', 'bhakti', 'shri ram', 'allah', 'jesus', 'acharya', 'guru']],
  ['Motivation & self-help', ['motivation', 'motivational', 'mindset', 'self improvement', 'self-improvement', 'self help', 'life coach', 'success', 'discipline', 'inspiration', 'quotes', 'wisdom', 'psychology', 'productivity']],
  ['Science & space', ['science', 'scientist', 'space', 'nasa', 'isro', 'physics', 'chemistry', 'biology', 'astronomy', 'researcher', 'phd', 'professor', 'earthquake']],
  ['History', ['history', 'historian', 'heritage', 'archaeology', 'ancient', 'itihasa']],
  ['Education & exams', ['education', 'teacher', 'teaching', 'exam', 'exams', 'upsc', 'neet', 'jee', 'student', 'learn', 'learning', 'tutor', 'school', 'university', 'courses']],
  ['Books & writers', ['author', 'writer', 'writing', 'books', 'book', 'poet', 'poetry', 'poems', 'novel', 'novelist', 'storyteller', 'blogger']],
  ['Art & photography', ['art', 'artist', 'painter', 'painting', 'sketch', 'illustrator', 'photographer', 'photography', 'design', 'designer', '3d']],
];
// Fallbacks when no keyword matched.
const CELEB_FOLLOWERS = 500000;          // verified and this big: International celebrities
const PERSONAL_MAX_FOLLOWERS = 300;      // enriched, this small, not verified: always kept as a personal account
const INTERACT_KEEP = 3;                 // replies + mentions + reposts + DMs at or above this: always kept

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMPILED = RULES.map(([cat, words]) => [cat, new RegExp('(^|[^\\p{L}\\p{N}_])(' + words.map(escapeRe).join('|') + ')(?=$|[^\\p{L}\\p{N}_])', 'iu')]);
const GROUP_OF = Object.fromEntries(TAXONOMY.flatMap(([g, , cs]) => cs.map((c) => [c, g])));
const cleanBio = (b) => (b || '').replace(/\s*(Follows you\s*)?(Followed by .*|Not followed by anyone you.re following)\s*$/, '');

// Always-kept reason, or '' if the account can be offered for unfollowing. Mutuals are never always-kept:
// they have their own group.
function keptReason(r) {
  if ((r.protect || '').toLowerCase() === 'no') return '';                // the user switched protection off on the "See them" screen
  if ((r.close_friend || '') === 'yes') return 'Close friend';             // Instagram close friends list
  if ((r.follows_you || '') === 'yes') return '';
  if ((+r.total_interactions || 0) >= INTERACT_KEEP) return 'You interact with this account';
  const fol = +r.followers_count || 0;
  if (r.enriched_at && r.verified !== 'yes' && fol > 0 && fol <= PERSONAL_MAX_FOLLOWERS) return 'Small personal account';
  return '';
}
// One main category for an account, plus what decided it.
function categorize(r) {
  const st = (r.account_state || '').toLowerCase();
  if (st === 'suspended' || st === 'withheld' || st === 'not_found' || (r.action || '').toLowerCase() === 'withheld') return { cat: 'Suspended or withheld', why: 'Account is ' + (st || 'withheld') };
  if (r.muted === 'yes' || r.blocked === 'yes') return { cat: 'Muted or blocked by you', why: r.muted === 'yes' ? 'You muted it' : 'You blocked it' };
  if (r.follows_you === 'yes') return { cat: 'Mutual follows', why: 'Follows you back' };
  const text = [r.username, r.display_name, cleanBio(r.bio)].join(' ');
  for (const [cat, re] of COMPILED) { const m = re.exec(text); if (m) return { cat, why: `matched "${m[2]}"` }; }
  if (r.verified === 'yes' && (+r.followers_count || 0) >= CELEB_FOLLOWERS) return { cat: 'International celebrities', why: 'Verified, very large account' };
  return { cat: 'No category matched', why: r.enriched_at ? 'No keyword matched' : 'Not enriched yet' };
}

if (typeof module !== 'undefined') module.exports = { TAXONOMY, RULES, categorize, keptReason, GROUP_OF };
