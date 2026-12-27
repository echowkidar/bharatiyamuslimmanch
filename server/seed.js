const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { db, nextCounter } = require('./db');
const cfg = require('./config');

const PAGES = {
  about: ['मंच परिचय', `<h2>भारतीय मुस्लिम मंच</h2>
<p>भारतीय मुस्लिम मंच एक राष्ट्रीय मंच है जो भारतीय संविधान के दायरे में रहकर शिक्षा, इंसाफ़, रोज़गार, नागरिक अधिकारों और आपसी भाईचारे के लिए काम करता है।</p>
<p>मंच के संरक्षक <b>जनाब मोहम्मद अदीब</b> (पूर्व सांसद, राज्यसभा) हैं तथा राष्ट्रीय संयोजक <b>डॉ. मुमताज़ आलम रिज़वी</b> हैं।</p>
<h3>हमारा विश्वास</h3>
<ul><li>संविधान सर्वोपरि है — बराबरी, इज़्ज़त और इंसाफ़ हर नागरिक का हक़ है।</li><li>तालीम और रोज़गार से ही क़ौम और मुल्क की तरक़्क़ी मुमकिन है।</li><li>सर्वसमाज के साथ संवाद और भाईचारा हमारी ताक़त है।</li></ul>
<p><i>(यह पृष्ठ एडमिन पैनल → पेज में जाकर बदला जा सकता है।)</i></p>`],
  constitution: ['उद्देश्य एवं संविधान', `<h2>मंच के उद्देश्य</h2>
<ol><li>भारतीय संविधान के मूल्यों — न्याय, स्वतंत्रता, समता और बंधुत्व — की रक्षा और जन-जागरूकता।</li><li>शिक्षा, छात्रवृत्ति, कौशल विकास और रोज़गार के अवसरों तक युवाओं की पहुँच।</li><li>वक़्फ़ संपत्तियों की सुरक्षा और ज़रूरतमंदों को विधिक सहायता।</li><li>सांप्रदायिक सौहार्द, आपसी संवाद और अमन को बढ़ावा।</li><li>महिलाओं, वंचित व कमज़ोर वर्गों के सशक्तिकरण के लिए काम।</li></ol>
<p><i>(मंच का पंजीकृत संविधान/नियमावली यहाँ एडमिन पैनल से जोड़ें।)</i></p>`],
  privacy: ['गोपनीयता नीति', `<p>हम आपकी निजी जानकारी (नाम, मोबाइल, पता, फ़ोटो आदि) केवल सदस्यता, रसीद और मंच के संचार के उद्देश्य से एकत्र करते हैं। आपकी जानकारी बिना आपकी सहमति के किसी तीसरे पक्ष को नहीं बेची या साझा की जाएगी, सिवाय क़ानूनी आवश्यकता के।</p>
<p>ऑनलाइन भुगतान अधिकृत पेमेंट गेटवे के माध्यम से होते हैं; हम आपके कार्ड/UPI की संवेदनशील जानकारी अपने पास संग्रहीत नहीं करते।</p>
<p>जानकारी में सुधार या हटाने के लिए कृपया संपर्क पृष्ठ से हमें लिखें।</p>`],
  terms: ['नियम एवं शर्तें', `<p>इस वेबसाइट का उपयोग करके आप इन शर्तों से सहमत होते हैं। सदस्यता आवेदन की स्वीकृति मंच के विवेक पर है। सदस्यता कार्ड केवल पहचान और सदस्यता सत्यापन हेतु है और हस्तांतरणीय नहीं है।</p>
<p>दान/योगदान स्वैच्छिक हैं। दाता को भारत का नागरिक होना चाहिए और राशि वैध स्रोत से होनी चाहिए।</p>`],
  refund: ['रिफंड नीति', `<p>दान/योगदान स्वैच्छिक होते हैं और सामान्यतः वापस नहीं किए जाते। तकनीकी कारण से दोहरी कटौती या असफल भुगतान में कटी राशि पेमेंट गेटवे के नियमों के अनुसार 5–7 कार्य दिवस में वापस आ जाती है। सहायता के लिए संपर्क पृष्ठ से हमें लिखें।</p>`],
};

const PRIVACY_CARD = '<p>सदस्यता कार्ड (नाम, फ़ोटो, पिता/पति का नाम, पद, ज़िला, सदस्यता संख्या) पंजीकृत मोबाइल नंबर डालकर खोला जा सकता है, इसलिए जिसे आपका नंबर पता है वह आपका कार्ड देख सकता है। वेबसाइट की खोज में सदस्य का नाम तभी दिखता है जब सदस्य ने इसकी अनुमति दी हो; यह अनुमति कभी भी वापस ली जा सकती है।</p>';
const PRIVACY_REF = '<p>यदि आप किसी सदस्य के निमंत्रण लिंक या कोड से जुड़ते हैं, तो मंच के रिकॉर्ड में दर्ज होता है कि आपको किसने जोड़ा। उस सदस्य को केवल जुड़े लोगों की संख्या दिखती है, आपका नाम या मोबाइल नहीं। लिंक खोलने वाले को निमंत्रण देने वाले का नाम दिखता है, और लिंक 30 दिन तक ब्राउज़र की कुकी में याद रहता है।</p>';
const PRIVACY_REF_EN = "<p>If you join through a member's invite link or code, the Manch records who invited you. That member sees only how many people joined, never your name or mobile number. Anyone who opens the link sees the inviter's name, and the link is remembered in a browser cookie for 30 days.</p>";
const PAGES_EN = {
  about: ['About us', `<h2>Bharatiya Muslim Manch</h2>
<p>Bharatiya Muslim Manch is a national platform that works within the framework of the Indian Constitution for education, justice, livelihood, civil rights and mutual brotherhood.</p>
<p>The patron of the Manch is <b>Mohammad Adeeb</b> (former Member of Parliament, Rajya Sabha) and its National Convenor is <b>Dr. Mumtaz Alam Rizvi</b>.</p>
<h3>What we believe</h3>
<ul><li>The Constitution is supreme: equality, dignity and justice are the right of every citizen.</li><li>Only education and employment can bring progress to the community and the country.</li><li>Dialogue and brotherhood with all communities are our strength.</li></ul>`],
  constitution: ['Aims & Constitution', `<h2>Aims of the Manch</h2>
<ol><li>To protect the values of the Indian Constitution (justice, liberty, equality and fraternity) and spread awareness of them.</li><li>To help young people reach education, scholarships, skill development and employment.</li><li>To protect waqf properties and give legal help to those in need.</li><li>To promote communal harmony, dialogue and peace.</li><li>To work for the empowerment of women and of deprived and weaker sections.</li></ol>`],
  privacy: ['Privacy policy', `<p>We collect your personal information (name, mobile, address, photo and so on) only for membership, receipts and communication from the Manch. It will not be sold to or shared with any third party without your consent, except where the law requires it.</p>
<p>Online payments are made through an authorised payment gateway; we do not store sensitive card/UPI information.</p>
<p>A membership card (name, photo, father's/husband's name, designation, district, membership number) can be opened by entering the registered mobile number, so anyone who knows your number can see your card. A member appears in the site search only with the member's permission, which can be withdrawn at any time.</p>
<p>To correct or delete your information, please write to us from the contact page.</p>`],
  terms: ['Terms & conditions', `<p>By using this website you agree to these terms. Approval of a membership application is at the discretion of the Manch. The membership card is only for identification and verification of membership and is not transferable.</p>
<p>Donations are voluntary. The donor must be a citizen of India and the money must come from a lawful source.</p>`],
  refund: ['Refund policy', `<p>Donations are voluntary and are generally not refunded. If an amount is deducted twice or a payment fails for a technical reason, the money is returned in 5–7 working days under the rules of the payment gateway. For help, please write to us from the contact page.</p>`],
};
const LEADERS_EN = [
  ['राज्यसभा के पूर्व सदस्य (2008–2014), उत्तर प्रदेश। अलीगढ़ मुस्लिम विश्वविद्यालय के पूर्व छात्र एवं पूर्व कोर्ट सदस्य। संविधान, शिक्षा और वक़्फ़ संरक्षण के मुद्दों पर मुखर आवाज़।', 'Former member of the Rajya Sabha (2008–2014) from Uttar Pradesh. Alumnus and former Court member of Aligarh Muslim University. A strong voice on the Constitution, education and the protection of waqf.'],
  ['भारतीय मुस्लिम मंच के राष्ट्रीय संयोजक। मंच के संगठनात्मक विस्तार और राज्यों/ज़िलों में इकाइयों के गठन का नेतृत्व।', 'National Convenor of Bharatiya Muslim Manch. Leads the growth of the organisation and the formation of units in states and districts.'],
];

function run() {
  // first admin
  if (!db.prepare('SELECT 1 FROM users LIMIT 1').get()) {
    let pw = cfg.ADMIN_PASSWORD;
    const generated = !pw;
    if (generated) pw = crypto.randomBytes(9).toString('base64url');
    db.prepare(`INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,'super')`).run(cfg.ADMIN_USER.toLowerCase(), 'Administrator', bcrypt.hashSync(pw, 11));
    console.log('============================================================');
    console.log(` Admin created -> user: ${cfg.ADMIN_USER.toLowerCase()}  ${generated ? 'password: ' + pw + '   (change it after login!)' : '(password from ADMIN_PASSWORD)'}`);
    console.log('============================================================');
  }
  // Password reset: set ADMIN_RESET=1 together with ADMIN_PASSWORD, redeploy once, then remove ADMIN_RESET.
  if (process.env.ADMIN_RESET === '1' && cfg.ADMIN_PASSWORD) {
    const u = cfg.ADMIN_USER.toLowerCase(), h = bcrypt.hashSync(cfg.ADMIN_PASSWORD, 11);
    const r = db.prepare("UPDATE users SET password_hash=?, active=1, role='super' WHERE username=?").run(h, u);
    if (!r.changes) db.prepare("INSERT INTO users(username,name,password_hash,role) VALUES(?,?,?,'super')").run(u, 'Administrator', h);
    console.log(` Admin password RESET for user '${u}' from ADMIN_PASSWORD. Now remove ADMIN_RESET from env.`);
  }
  const insP = db.prepare('INSERT OR IGNORE INTO pages(slug,title,body) VALUES(?,?,?)');
  for (const [slug, [title, body]] of Object.entries(PAGES)) insP.run(slug, title, body);

  // Text the admin has edited is never touched.
  const enP = db.prepare('UPDATE pages SET title_en=?, body_en=? WHERE slug=? AND body=? AND body_en IS NULL AND title_en IS NULL');
  for (const [slug, [t, b]] of Object.entries(PAGES_EN)) enP.run(t, b, slug, PAGES[slug][1]);
  const parts = PAGES.privacy[1].split('\n'), privacy = (...add) => [...parts.slice(0, 2), ...add, ...parts.slice(2)].join('\n');
  db.prepare("UPDATE pages SET body=? WHERE slug='privacy' AND body IN (?,?)").run(privacy(PRIVACY_CARD, PRIVACY_REF), privacy(), privacy(PRIVACY_CARD));
  const en = PAGES_EN.privacy[1].split('\n');
  db.prepare("UPDATE pages SET body_en=? WHERE slug='privacy' AND body_en=?").run([...en.slice(0, 3), PRIVACY_REF_EN, ...en.slice(3)].join('\n'), PAGES_EN.privacy[1]);

  if (!db.prepare('SELECT 1 FROM leaders LIMIT 1').get()) {
    const ins = db.prepare('INSERT INTO leaders(name,name_en,title,title_en,bio,grp,sort,facebook) VALUES(?,?,?,?,?,?,?,?)');
    ins.run('जनाब मोहम्मद अदीब', 'Mohammad Adeeb', 'संरक्षक • पूर्व सांसद (राज्यसभा)', 'Patron • Former Member of Parliament (Rajya Sabha)',
      'राज्यसभा के पूर्व सदस्य (2008–2014), उत्तर प्रदेश। अलीगढ़ मुस्लिम विश्वविद्यालय के पूर्व छात्र एवं पूर्व कोर्ट सदस्य। संविधान, शिक्षा और वक़्फ़ संरक्षण के मुद्दों पर मुखर आवाज़।', 'patron', 1, '');
    ins.run('डॉ. मुमताज़ आलम रिज़वी', 'Dr. Mumtaz Alam Rizvi', 'राष्ट्रीय संयोजक', 'National Convenor',
      'भारतीय मुस्लिम मंच के राष्ट्रीय संयोजक। मंच के संगठनात्मक विस्तार और राज्यों/ज़िलों में इकाइयों के गठन का नेतृत्व।', 'convenor', 2, 'https://www.facebook.com/mumtaz.alam.1650');
    db.prepare("UPDATE leaders SET photo='/img/leaders/mumtaz.webp' WHERE grp='convenor'").run();
  }

  const enL = db.prepare('UPDATE leaders SET bio_en=? WHERE bio=? AND bio_en IS NULL');
  for (const [hi, en] of LEADERS_EN) enL.run(en, hi);

  if (process.env.SEED_DEMO === '1' && !db.prepare('SELECT 1 FROM press LIMIT 1').get()) demo();
}

function demo() {
  const now = new Date();
  const d = (n) => new Date(now.getTime() - n * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  const ds = (n) => new Date(now.getTime() + n * 864e5).toISOString().slice(0, 10);
  const p = db.prepare(`INSERT INTO press(title,summary,body,status,published_at,created_by) VALUES(?,?,?,'published',?,'demo')`);
  p.run('[नमूना] मंच ने नई सदस्यता अभियान की घोषणा की', 'यह एक नमूना प्रेस विज्ञप्ति है — असली विज्ञप्तियाँ एडमिन पैनल से जोड़ें।', '<p>यह केवल नमूना सामग्री है ताकि वेबसाइट का डिज़ाइन देखा जा सके। असली प्रेस विज्ञप्ति एडमिन पैनल में <b>प्रेस विज्ञप्ति</b> मेन्यू से जोड़ें।</p>', d(1));
  p.run('[नमूना] संविधान दिवस पर संगोष्ठी का आयोजन', 'नमूना सामग्री।', '<p>नमूना सामग्री।</p>', d(5));
  p.run('[नमूना] शिक्षा सहायता कार्यक्रम की जानकारी', 'नमूना सामग्री।', '<p>नमूना सामग्री।</p>', d(9));
  const e = db.prepare(`INSERT INTO events(title,description,venue,event_date,status) VALUES(?,?,?,?, 'published')`);
  e.run('[नमूना] राष्ट्रीय सदस्यता सम्मेलन', 'नमूना कार्यक्रम विवरण।', 'नई दिल्ली', ds(14));
  e.run('[नमूना] युवा संवाद', 'नमूना कार्यक्रम विवरण।', 'लखनऊ', ds(30));
  e.run('[नमूना] विधिक सहायता शिविर', 'नमूना कार्यक्रम विवरण।', 'अलीगढ़', ds(-10));
  db.prepare('INSERT INTO notices(text,sort) VALUES(?,1)').run('यह नमूना (डेमो) सामग्री है — असली सूचनाएँ एडमिन पैनल → सूचना पट्टी से जोड़ें।');
  db.prepare(`INSERT INTO units(state_code,state,district,head_name,head_title,phone) VALUES('UP','उत्तर प्रदेश','लखनऊ','[नमूना] प्रदेश अध्यक्ष','प्रदेश अध्यक्ष','')`).run();
  db.prepare(`INSERT INTO campaigns(title,description,active) VALUES('शिक्षा सहायता कोष','ज़रूरतमंद छात्रों की मदद',1)`).run();
}

if (require.main === module) { run(); console.log('seeded'); }
module.exports = { run };
