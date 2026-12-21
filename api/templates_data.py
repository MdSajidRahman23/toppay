"""Built-in BP message library (safe fallback). Stable IDs: section prefix + number, never reused.
Placeholders: {m3} {m3_bn} {m3_bn_sp} {m1_bn} are filled automatically; any other {name} is typed by the reviewer.
Items marked "new": true came from the real return-reason dump and wait for your review.
"""
import json

_RAW = r'''{
 "sections": [
  {
   "id": "address",
   "title": "ঠিকানা, ছবি ও অন্যান্য",
   "kind": "return",
   "items": [
    {
     "id": "adr.05",
     "text": "কাস্টমার এর NID এর ঠিকানা পার্মানেন্ট এড্রেস এই অপসন এ দিন এবং বর্তমান ঠিকানা Residential Address এই অপসন এ দিন।"
    },
    {
     "id": "adr.06",
     "text": "কাস্টমার এর সাথে bp এর ছবি তুলে Onsite photos এই অপসন এ সাবমিট করুন।"
    },
    {
     "id": "adr.07",
     "text": "Photo of Signature এ কাস্টমারের সাইন লাগবে। শুধু আঁকিঝুঁকি করে দিলে হবে না।"
    },
    {
     "id": "adr.08",
     "text": "মোবাইল বক্সের IMEI নম্বর স্পষ্টভাবে দেখা যায় এমন একটি ছবি তুলে Onsite photos এই অপসন এ সাবমিট করুন।"
    },
    {
     "id": "adr.09",
     "text": "কাস্টমারকে BP-এর সাথে নিজের মুখ দেখা যায় এমন একটি ছবি জমা দিতে হবে। Onsite photos এই অপসন এ সাবমিট করুন।"
    },
    {
     "id": "adr.10",
     "text": "মোবাইল বক্সের IMEI নম্বর সিস্টেমের IMEI-এর সাথে মিলে না। সিস্টেম এর IMEI নম্বর এবং মোবাইল box এর IMEI নম্বর এক হতে হবে।"
    },
    {
     "id": "adr.11",
     "text": "কাস্টমার এর PalmPay লোন অ্যাপ থেকে ২টি স্ক্রিনশট জমা দিন।\n1. Login ID\n2. Payment History"
    },
    {
     "id": "adr.12",
     "text": "কাস্টমার এর MoMo Emi লোন অ্যাপ থেকে ২টি স্ক্রিনশট জমা দিন।\n1. Login ID\n2. Payment History"
    },
    {
     "id": "adr.13",
     "text": "কাস্টমার এবং জামিনদার এর সম্পর্ক ঠিক করে লিখুন"
    },
    {
     "id": "adr.14",
     "text": "অনুগ্রহ করে কলিগ এর নাম্বার টা পরিবর্তন করে দিন"
    },
    {
     "id": "adr.15",
     "text": "অনুগ্রহ করে কলিগ এর নাম এবং নাম্বার এর তথ্য সাবমিট করুন"
    },
    {
     "id": "adr.16",
     "text": "কাস্টমার এর PalmPay লোন অ্যাপ থেকে ২টি স্ক্রিনশট জমা দিন(যে নম্বর দিয়ে Toppay তে আবেদন করেছে সে নম্বর দিয়ে palmpay apps এ login করে তথ্য দিন। )\n1. লগইন আইডি সেকশন\n2. পেমেন্ট হিস্ট্রি সেকশন",
     "new": true,
     "source": "dump",
     "seen": 4
    },
    {
     "id": "adr.17",
     "text": "গ্রাহককে অবশ্যই সেই ইনস্টলমেন্ট PALMPAY LIMITED অ্যাপের (Login interface) এবং (Paid off & Unpaid) এই ২টি স্ক্রিনশট জমা দিতে হবে, যেখান থেকে তিনি পূর্বে ইনস্টলমেন্টে ফোন নিয়েছিলেন। স্ক্রিনশটগুলোতে তার নাম, নম্বর এবং লেনদেনের বিবরণ অবশ্যই থাকতে হবে।",
     "new": true,
     "source": "dump",
     "seen": 4
    },
    {
     "id": "adr.18",
     "text": "কাস্টমার এর SahajMobile লোন অ্যাপ থেকে ২টি স্ক্রিনশট জমা দিন(যে নম্বর দিয়ে toppay তে আবেদন করেছে সে নম্বর দিয়ে Sahaj apps এ login করে তথ্য দিন। )\n1. লগইন আইডি সেকশন\n2. পেমেন্ট হিস্ট্রি সেকশন",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "adr.21",
     "text": "কাস্টমারের ambala commerce এ লোন আছে , কাস্টমারের নাম , নাম্বার দেখিয়ে momo emiএ লগ ইন করে লগ ইন অংশের স্ক্রিনশট ও emi detailsএর লোন রেকর্ডের paidoff অংশের স্ক্রিনশট প্রদান করুন।",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "adr.22",
     "text": "কাস্টমার এর Ambala লোন অ্যাপ থেকে ২টি স্ক্রিনশট জমা দিন(যে নম্বর দিয়ে Ambala থেকে লোন নেওয়া হয়েছিল সে নম্বর দিয়ে Ambala apps এ login করে তথ্য দিন। )\n1. লগইন আইডি সেকশন\n2. পেমেন্ট হিস্ট্রি সেকশন",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "adr.23",
     "text": "কাস্টমার এর PalmPay লোন অ্যাপ থেকে ৩ টি স্ক্রিনশট জমা দিন(যে নম্বর দিয়ে Palmpay থেকে লোন নেওয়া হয়েছিল সে নম্বর দিয়ে palmpay apps এ login করে তথ্য দিন। )",
     "new": true,
     "source": "dump",
     "seen": 2
    }
   ]
  },
  {
   "id": "contact",
   "title": "যোগাযোগ করা যায়নি",
   "kind": "return",
   "items": [
    {
     "id": "con.01",
     "text": "কাস্টমার কে কল করে পাওয়া যায় নি। ফোন বন্ধ।"
    },
    {
     "id": "con.02",
     "text": "কাস্টমার কোন কথা শুনতে পান না। অনুগ্রহ করে নেটওয়ার্ক পাওয়া যায় এমন জায়গায় গিয়ে কথা বলুন অথবা কাস্টমার এর সিম টি আপনার (বিপি) ফোন এ তুলুন।"
    },
    {
     "id": "con.03",
     "text": "গ্রাহকের সাথে ৩ বার যোগাযোগের চেষ্টা করেও যোগাযোগ সম্ভব হয়নি। অনুগ্রহ করে উনাকে বলুন ফোন রিসিভ করতে।"
    },
    {
     "id": "con.04",
     "text": "কাস্টমার কে কল করে পাওয়া যায় নি। ফোন রিসিভ করছেন না। অনুগ্রহ করে উনাকে বলুন ফোন রিসিভ করতে।"
    },
    {
     "id": "con.05",
     "text": "জামিনদার কে কল করে পাওয়া যায় নি। ফোন রিসিভ করছেন না। অনুগ্রহ করে উনাকে বলুন ফোন রিসিভ করতে।"
    },
    {
     "id": "con.06",
     "text": "জামিনদার কে কল করে পাওয়া যায় নি। ফোন বন্ধ। নম্বর চেক করে রিসাবমিট করুন।"
    },
    {
     "id": "con.07",
     "text": "Colleague কে কল করে পাওয়া যায় নি। ফোন বন্ধ।"
    },
    {
     "id": "con.08",
     "text": "কাস্টমার এবং জামিনদার কে কল করে পাওয়া যায় নি।"
    },
    {
     "id": "con.09",
     "text": "জামিনদার কে কল করে পাওয়া যায় নি।"
    },
    {
     "id": "con.10",
     "text": "জামিনদার এর নম্বর ভুল সঠিক ফোন নম্বর দিন।"
    },
    {
     "id": "con.11",
     "text": "বিপির সাথে যোগাযোগ করা সম্ভব হয়নি"
    },
    {
     "id": "con.12",
     "text": "BP কে কল করে পাওয়া যায় নি। ফোন বন্ধ। নম্বর চেক করে রিসাবমিট করুন।"
    },
    {
     "id": "con.13",
     "text": "অনুগ্রহ করে জামিনদার এর একটি ভিডিও whatsapp গ্রুপ এ share করুন যেখানে জামিনদার উনার নাম বলবেন এবং কাস্টমার এর সাথে উনার কি সম্পর্ক সেটা বলবেন। ধন্যবাদ।"
    },
    {
     "id": "con.14",
     "text": "অনুগ্রহ করে রিটার্ন এর কারণগুলো ভালো করে দেখুন , সংশোধন না করে বার বার রিসাবমিট করলে ডাটা টি রিজেক্ট হয়ে যাবে।"
    },
    {
     "id": "con.15",
     "text": "অনুগ্রহ করে কাস্টমারের ব্যক্তিগত মোবাইল নম্বর দিন। অফিস/অফিসিয়াল ফোন নম্বর গ্রহণযোগ্য নয়।",
     "source": "engine"
    }
   ]
  },
  {
   "id": "statement",
   "title": "Statement",
   "kind": "return",
   "items": [
    {
     "id": "stm.01",
     "text": "গ্রাহকের কমপক্ষে ১টি সম্পূর্ণ Calendar Month-এর PDF বিকাশ/নগদ/ব্যাংক স্টেটমেন্ট প্রদান করুন। চলতি মাসের ক্ষেত্রে মাসের ১ তারিখ থেকে আবেদনের দিন পর্যন্ত স্টেটমেন্টে সম্মিলিত Cash In + Cash Out (Debit + Credit) কমপক্ষে {min_tx} টাকা হতে হবে (৳{money_tolerance} tolerance প্রযোজ্য)। পর্যাপ্ত লেনদেন না থাকলে গত ৩ মাসের স্টেটমেন্ট দিন।"
    },
    {
     "id": "stm.02",
     "text": "গ্রাহকের গত ৩ মাসের , {m1_bn} এর ১ তারিখ থেকে ({m3}) PDF স্টেটমেন্ট প্রদান করা হয়নি,অনুগ্রহ করে সাবমিট করুন ।"
    },
    {
     "id": "stm.03",
     "text": "অনুগ্রহ করে বিকাশের ৩ মাসের ({m3_bn}) স্টেটমেন্ট দিন।"
    },
    {
     "id": "stm.04",
     "text": "প্রদত্ত স্টেটমেন্টে পর্যাপ্ত লেনদেন পাওয়া যায়নি। অনুগ্রহ করে পর্যাপ্ত Cash In + Cash Out (Debit + Credit) মিলিয়ে কমপক্ষে {min_tx} টাকা (৳{money_tolerance} tolerance প্রযোজ্য) লেনদেনসহ ৩ মাসের PDF বিকাশ/নগদ/ব্যাংক স্টেটমেন্ট সাবমিট করুন।"
    },
    {
     "id": "stm.05",
     "text": "যেহেতু বর্তমানে নগদ (Nagad) অ্যাপটি সচল থাকলেও স্টেটমেন্ট ডাউনলোড করা যাচ্ছে না, তাই অনুগ্রহ করে ১লা {m1_bn} থেকে শুরু করে গত ৩ মাসের লেনদেনের স্ক্রিনশট এবং একই সময়ের একটি ভিডিও প্রদান করুন। ভিডিওটি রেকর্ড করার সময় অনুগ্রহ করে ধীরে ধীরে স্ক্রল করবেন, যাতে প্রতিটি লেনদেন স্পষ্টভাবে দেখা যায়। পিডিএফ (PDF) ডাউনলোড সুবিধাটি পুনরায় চালু হলে, আমরা আমাদের আগের পদ্ধতিতে ফিরে যাব এবং তখন আপনার কাছে পিডিএফ ফাইলগুলো চাইব।"
    },
    {
     "id": "stm.06",
     "text": "গ্রাহকের অন্য একটি কোম্পানি থেকে পূর্বে একটি লোন ছিল, এবং সেই লোনটি এখনও আছে কি না তা নিশ্চিত করার জন্য আমাদের প্রমাণ প্রয়োজন। অন্য একটি ফোনের লোন পেমেন্ট অ্যাপ (Palmpay) থেকে স্ক্রিনশট প্রয়োজন: ১. লগইন আইডি অংশ ২. পেমেন্ট হিস্ট্রি অংশ ((loan records থেকে paid off এর স্ক্রিনশট দিতে হবে।"
    },
    {
     "id": "stm.07",
     "text": "বিকাশ স্টেটমেন্ট কাস্টমারের নামে নেই, উনি যদি উনার ফ্যামিলি মেম্বার(মা,বাবা,ভাই,বোন ) কারো নাম একাউন্ট খুলে থাকে এবং তার স্টেটমেন্ট দিতে চাচ্ছে গ্রাহক, তাহলে সেই ব্যক্তিকে গ্যারান্টার হিসেবে দিতে হবে।"
    },
    {
     "id": "stm.09",
     "text": "অনুগ্রহ করে গত ৩ মাসের বিকাশ এর Details স্টেটমেন্ট জমা দিন (সামারি/সংক্ষিপ্ত স্টেটমেন্ট গ্রহণযোগ্য নয়)।"
    },
    {
     "id": "stm.10",
     "text": "কাস্টমার/জামিনদার কারো নম্বর দিয়ে বিকাশ স্টেটমেন্টটি ওপেন হচ্ছে না;সঠিক PDF প্রদান করুন।"
    },
    {
     "id": "stm.11",
     "text": "যেহেতু কাস্টমার মায়ের বিকাশ স্টেটমেন্ট জমা দিয়েছেন,তাই মাকে জামিনদার হিসেবে দিতে হবে।\n(কাস্টমার এর মা এর বয়স যদি {g_age_max} বছরের বেশি হয় তাহলে মা এর NID কার্ড এর ছবি On site photos এই অপসন এ সাবমিট করুন এবং মা বাদে অন্য একজন ফার্স্ট ব্লাড রিলেটিভ (বাবা/ভাই/বোন) কে জামিনদার হিসেবে দিন।)"
    },
    {
     "id": "stm.13",
     "text": "যেহেতু কাস্টমার বাবার বিকাশ স্টেটমেন্ট জমা দিয়েছেন,তাই বাবাকে জামিনদার হিসেবে দিতে হবে।\n(কাস্টমার এর বাবার বয়স যদি ৬৫ বছরের বেশি হয় তাহলে জামিনদার হিসেবে বাবাকে দেবেন না। বাবার NID কার্ডের ছবি On-site Photos অপশনে সাবমিট করুন এবং জামিনদার হিসেবে অন্য উপযুক্ত ফার্স্ট ব্লাড রিলেটিভ (মা / ভাই / বোন) দিন।)"
    },
    {
     "id": "stm.14",
     "text": "কাস্টমার এর bkash স্টেটমেন্ট তার Wife এর নাম এ। Policy অনুযায়ী কাস্টমার এর marriage certificate অথবা কাস্টমার এর সন্তানের NID/ জন্ম নিবন্ধনের ছবি দিতে হবে (জন্ম নিবন্ধন https://bdbirthcertificatecheck.com/ এই ওয়েবসাইট থেকে চেক করে স্ক্রিনশট দিতে হবে ) ।"
    },
    {
     "id": "stm.15",
     "text": "মিনি স্টেটমেন্ট গ্রহণযোগ্য নয় ,ব্যাংক থেকে details স্টেটমেন্ট নিয়ে আসুন অথবা ব্যাংক এর apps থেকে details স্টেটমেন্ট ডাউনলোড করে pdf ফাইল submit করুন।"
    },
    {
     "id": "stm.16",
     "text": "কাস্টমার উনার স্বামীর /স্ত্রীর স্টেটমেন্ট দিয়েছে , তাই প্রয়োজনীয় সম্পর্ক প্রমাণ (ম্যারেজ সার্টিফিকেট / সন্তানের জন্ম নিবন্ধন / NID) সাবমিট করতে হবে, যা সাবমিট করা হয়নি অনুগ্রহ করে প্রয়োজনীয় তথ্য সহ রিসাবমিট করুন।"
    },
    {
     "id": "stm.17",
     "text": "হোয়াটসঅ্যাপ গ্রুপে কাস্টমারের bKash অ্যাপের একটি ভিডিও শেয়ার করুন, যেখানে নাম, নম্বর এবং লেনদেন স্পষ্টভাবে দেখা যায়।"
    },
    {
     "id": "stm.18",
     "text": "কাস্টমারের bKash স্টেটমেন্টে নাম show করছে না , নাম না থাকলে App login থেকে Statement download করে পাসওয়ার্ড দিয়ে ওপেন করা পর্যন্ত স্ক্রিন রেকর্ড করে whatsapp group এ সাবমিট করুন।"
    },
    {
     "id": "stm.19",
     "text": "কাস্টমারের Nagad স্টেটমেন্টে নাম show করছে না , নাম না থাকলে Nagad অ্যাপের একটি ভিডিও হোয়াটসঅ্যাপ গ্রুপে শেয়ার করুন, যেখানে নাম, নম্বর এবং লেনদেন স্পষ্টভাবে দেখা যায়। এবং Nagad থেকে যে ইমেইল এ স্টেটমেন্ট পাঠোনো হয়েছে সেটাও স্ক্রিনরেকর্ড করে পাঠান।"
    },
    {
     "id": "stm.20",
     "text": "গ্রাহকের বিকাশ স্টেটমেন্টটি অবশ্যই হতে হবে গ্রাহক কিংবা জামিনদারের নাম্বার দিয়ে লক করে পাসওয়ার্ড প্রটেক্ট করে দেওয়া , অনুগ্রহ করে সঠিকভাবে স্টেটমেন্টটি পাসওয়ার্ড লক করে দিয়ে সাবমিট করুন , ধন্যবাদ."
    },
    {
     "id": "stm.21",
     "text": "অনুগ্রহ করে নগদ স্টেটমেন্ট এর লগইন এবং ট্রানসাকশান হিস্টোরি ভিডিও হোয়াটস্যাপ গ্রুপে সাবমিট করুন"
    },
    {
     "id": "stm.22",
     "text": "কাস্টমার স্যালারি স্লিপ দিয়েছেন এবং Business hour এর পরে আবেদন করেছেন। অনুগ্রহ করে আবেদন টি business hour (সকাল ৯ টা থেকে বিকেল ৫ টা) এর মধ্যে করার জন্য অনুরোধ করা হলো।"
    },
    {
     "id": "stm.23",
     "text": "কাস্টমার যে স্যালারি স্লিপ দিয়েছেন সেখানে কোম্পানি থেকে দেওয়া কোম্পানি এর পরিচিতি , স্যালারি স্লিপ যাচাই এর জন্য যোগাযোগের মাধ্যম , সিল এবং ওই ডিপার্টমেন্ট প্রধানের নাম পদবি সহ সাক্ষর থাকা লাগবে। যেটা এই স্যালারি স্লিপ এ নেই। তাই অনুগ্রহ করে কাস্টমার এর গত ৩ মাসের ({m3}) PDF বিকাশ/নগদ/ব্যাংক স্টেটমেন্ট প্রদান করুন।"
    },
    {
     "id": "stm.25",
     "text": "অনুগ্রহ করে গ্রাহকের স্টেটমেন্ট সাবমিট করবেন যখন ফাস্ট ব্লাডের (বাবা ,মা ,ভাই ,বোন ,স্ত্রী অথবা সন্তান) কেউ জামিনদার হিসেবে কিস্তির দায়ভার গ্রহণ করবেন না । অথবা তখনই ফার্স্ট ব্লাডের স্টেটমেন্ট গ্রহণযোগ্য হবে যখন ফার্স্ট ব্লাডের ব্যক্তি (বাবা ,মা ,ভাই ,বোন ,স্ত্রী অথবা সন্তান) জামিনদার হিসেবে দায়ভার গ্রহণ করবেন।",
     "new": true,
     "source": "dump",
     "seen": 5
    },
    {
     "id": "stm.26",
     "text": "যেহেতু কাস্টমার মায়ের বিকাশ স্টেটমেন্ট জমা দিয়েছেন,তাই মাকে জামিনদার হিসেবে দিতে হবে।",
     "new": true,
     "source": "dump",
     "seen": 3
    },
    {
     "id": "stm.27",
     "text": "যেহেতু কাস্টমার বাবার বিকাশ স্টেটমেন্ট জমা দিয়েছেন, তাই বাবাকে জামিনদার হিসেবে দিতে হবে। তবে বাবার বয়স ৬৫ বছরের বেশি হলে বাবাকে জামিনদার করবেন না। বাবার NID কার্ডের ছবি On-site Photos অপশনে সাবমিট করুন এবং জামিনদার হিসেবে অন্য উপযুক্ত ফার্স্ট ব্লাড রিলেটিভ (মা / ভাই / বোন) দিন।",
     "new": true,
     "source": "dump",
     "seen": 3
    },
    {
     "id": "stm.28",
     "text": "প্রদত্ত bkash statement কাস্টমার এর না, সঠিক স্টেট্মেন্ট প্রদান করুন।কাস্টমার অথবা তার বাবা-মা/ভাই-বোনের ব্যাংক/bKash/নগদ/রকেট স্টেটমেন্ট জমা দিন। (যার স্টেটমেন্ট দেওয়া হবে, তাকে গ্যারান্টর হিসেবে দিতে হবে)। non blood গ্যারেন্টর এর স্টেট্মেন্ট গ্রহনযোগ্য নয়",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "stm.29",
     "text": "শুধুমাত্র কাস্টমার ও গেরান্টরের নামের স্টেট্মেন্ট গ্রহনযোগ্য ।এক্ষেত্রে হয় গেরান্টর পরিবর্তন করতে হবে অথবা স্টেট্মেন্ট পরিবর্তন করতে হবে ।গেরান্টরের নামের স্টেট্মেন্ট প্রদান করলে, গেরান্টর অবশ্যই কাস্টমারের আপন ভাই ,বোন, মা, বাবা ,সন্তান,অথবা স্ত্রি হতে হবে । গেরান্টরের বয়স {g_age_min}-{g_age_max} বছরের মধ্যে হতে হবে ।স্বামি /স্ত্রির স্টেট্মেন্ট ব্যাবহার করলে তাদের বিয়ের কাবিন নামা অথবা সন্তানের জন্ম সনদ প্রদান করুন।",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "stm.30",
     "text": "কাস্টমারের তার নিজের নামে অথবা তার বাবা-মা, ভাই-বোনের নামে স্টেটমেন্ট দিতে হবে। সেক্ষেত্রে, যার নামে স্টেটমেন্ট দেওয়া হচ্ছে তাকে জামিনদার দিতে হবে।",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "stm.31",
     "text": "কাস্টমারের নিজের স্টেটমেন্ট হলে PDF-এর printed Account No. অবশ্যই Customer-এর application number-এর সঙ্গে মিলতে হবে। First-blood relative বা স্বামী/স্ত্রীর স্টেটমেন্ট হলে printed Account No. Customer অথবা Guarantor-এর application number—যেকোনো একটির সঙ্গে মিলতে হবে। PDF password-ও printed Account No.-এর সঙ্গে মিলতে হবে। নম্বর না মিললে সঠিক statement ও application number দিন।"
    },
    {
     "id": "stm.32",
     "text": "For customers who are unable to obtain their Rocket statements, please provide whatever transaction records you can access. If possible, Last 3 months.\n\nKindly include the following screenshots:\n\n* The initial Rocket app interface.\n\n* The app interface after logging in.\n\n* Profile page.\n\n* Transaction history covering the longest available period.\n\nAdditionally, please provide a video recording starting from the login process and continuing through your profile, account balance, and transaction history. While recording, please scroll slowly to ensure that all relevant details are clearly visible and understandable.\n\nPlease note that if the provided screenshots or video are unclear, incomplete, or insufficient for verification, the application may be returned for further clarification.\n\nThank you for your cooperation."
    }
   ]
  },
  {
   "id": "nid",
   "title": "NID",
   "kind": "return",
   "items": [
    {
     "id": "nid.01",
     "text": "অনুগ্রহ করে কাস্টমার এর NID এর স্পষ্ট ছবি দিন। কাস্টমার এর চেহারা বোঝা যায় না।"
    },
    {
     "id": "nid.02",
     "text": "কাস্টমারের NID-এর উভয় পাশের ছবি জমা দিন (অরিজিনাল NID, অথবা কালার স্ক্যান / কালার প্রিন্ট)। সাদা-কালো ফটোকপি গ্রহণযোগ্য নয়।"
    },
    {
     "id": "nid.03",
     "text": "জামিনদার এর Original NID , ফটোকপি/স্ক্যান কপি NID গ্রহণযোগ্য , ফোন থেকে ফোনে তোলা ছবি গ্রহণযোগ্য না"
    },
    {
     "id": "nid.04",
     "text": "কাস্টমার এর NID নির্বাচন অফিস থেকে বাতিল করা হয়েছে। পলিসি অনুযায়ী বাতিল NID গ্রহণযোগ্য নয়। অনুগ্রহ করে কাস্টমার এর অরিজিনাল NID এর ছবি দিন।"
    },
    {
     "id": "nid.05",
     "text": "জামিনদার এর NID নির্বাচন অফিস থেকে বাতিল করা হয়েছে। পলিসি অনুযায়ী বাতিল NID গ্রহণযোগ্য নয়। অনুগ্রহ করে জামিনদার এর অরিজিনাল NID এর ছবি দিন। জামিনদার এর NID কার্ড এর ফটোকপি, স্ক্যান কপি গ্রহণযোগ্য।"
    },
    {
     "id": "nid.06",
     "text": "অনুগ্রহ করে জামিনদারের জাতীয় পরিচয় পত্রটি পরিবর্তন করে স্মার্ট কার্ডের উভয় পাশের ছবি সাবমিট করুন কারণ যে জাতীয় পরিচয় পত্রটি সাবমিট করেছেন সেটি ফুটো করা বা ছিদ্র করা যা গ্রহণযোগ্য নয়"
    },
    {
     "id": "nid.07",
     "text": "গ্রাহকের NID কার্ড টি EC পোর্টাল (Internet portal) থেকে পুনরায় ডাউনলোড করে সেটি কালার প্রিন্ট করে লেমিনেটেড করে তারপর সাবমিট করুন . বর্তমান NID কার্ডে তার কোন ফিঙ্গারপ্রিন্ট, সিগনেচার (Sign) দেখা যাচ্ছে না .সঠিকভাবে সাবমিট করবেন"
    },
    {
     "id": "nid.08",
     "text": "জামিনদার এর NID কার্ড এর স্পষ্ট ছবি দিন যেন উভয় পাশের সকল তথ্য বোঝা যায়।"
    },
    {
     "id": "nid.09",
     "text": "NID অনুযায়ী কাস্টমারের নাম সংশোধন করুন।"
    },
    {
     "id": "nid.10",
     "text": "NID অনুযায়ী গ্যারান্টরের নাম সংশোধন করুন।"
    },
    {
     "id": "nid.11",
     "text": "কাস্টমারের NID-এর উভয় পাশের ছবি দেওয়া হয় নি ।"
    },
    {
     "id": "nid.12",
     "text": "গ্যারান্টরের NID-এর উভয় পাশের ছবি দেওয়া হয় নি ।"
    },
    {
     "id": "nid.14",
     "text": "কাইন্ডলি কাস্টমারের NID কার্ডের ক্লিয়ার ছবি সাবমিট করুন (অরিজিনাল, কালার স্ক্যান বা কালার প্রিন্ট)। স্ক্রিনশট / সাদা-কালো ফটোকপি / মোবাইল ফোনের ভেতর থেকে তোলা ছবি গ্রহণ করা হয় না।",
     "new": true,
     "source": "dump",
     "seen": 3
    },
    {
     "id": "nid.15",
     "text": "অনুগ্রহ করে গ্রাহকের অরিজিনাল পরিষ্কার এবং স্পষ্ট , জাতীয় পরিচয় পত্রের উভয় পাশে ছবি সাবমিট করুন যেন চেহারা (face) পরিষ্কার এবং স্পষ্ট দেখা যায় ।",
     "new": true,
     "source": "dump",
     "seen": 2
    },
    {
     "id": "nid.16",
     "text": "অনুগ্রহ করে জামিনদারের স্পষ্ট এবং পরিষ্কার উভয় পাশের জাতীয় পরিচয় পত্রের ছবি সাবমিট করুন। জামিনদারের NID তে যেন ছবি স্পষ্ট এবং পরিষ্কার দেখা এবং বোঝা যায়।",
     "new": true,
     "source": "dump",
     "seen": 2
    }
   ]
  },
  {
   "id": "guarantor",
   "title": "Guarantor",
   "kind": "return",
   "items": [
    {
     "id": "gua.01",
     "text": "অনুগ্রহ করে কাস্টমার ও গ্যারান্টরের সম্পর্ক সংশোধন করুন।"
    },
    {
     "id": "gua.02",
     "text": "জামিনদারের বয়স {g_age_max} বছরের বেশি। অনুগ্রহ করে জামিনদার পরিবর্তন করুন (শুধুমাত্র মা/বাবা/ভাই/বোন/স্বামী/স্ত্রী, বয়স {g_age_min}–{g_age_max} বছর)।"
    },
    {
     "id": "gua.04",
     "text": "জামিনদারের বয়স {g_age_min} বছরের কম। অনুগ্রহ করে জামিনদার পরিবর্তন করুন ( বয়স {g_age_min}–{g_age_max} বছর)।"
    },
    {
     "id": "gua.05",
     "text": "জামিনদার রক্তের সম্পর্কযুক্ত বা স্বামী/স্ত্রী নন। অনুগ্রহ করে জামিনদার পরিবর্তন করুন (শুধুমাত্র মা/বাবা/ভাই/বোন/স্বামী/স্ত্রী, বয়স {g_age_min}–{g_age_max} বছর)।"
    },
    {
     "id": "gua.06",
     "text": "জামিনদার এর NID কার্ড টি EC পোর্টাল ( Internet portal) থেকে পুনরায় ডাউনলোড করে সেটি কালার প্রিন্ট করে লেমিনেটেড করে তারপর সাবমিট করুন . বর্তমান NID কার্ডে তার কোন ফিঙ্গারপ্রিন্ট, সিগনেচার (Sign) দেখা যাচ্ছে না .সঠিকভাবে সাবমিট করবেন"
    },
    {
     "id": "gua.07",
     "text": "জামিনদারের মায়ের নামের সাথে কাস্টমার এর মায়ের নাম এর মিল নেই। । অনুগ্রহ করে জামিনদার পরিবর্তন করুন (শুধুমাত্র মা/বাবা/ভাই/বোন/স্বামী/স্ত্রী, বয়স {g_age_min}–{g_age_max} বছর)।"
    },
    {
     "id": "gua.08",
     "text": "জামিনদার এই লোন এর দায়িত্ব নিতে রাজি নয় । অনুগ্রহ করে জামিনদার পরিবর্তন করুন (শুধুমাত্র মা/বাবা/ভাই/বোন/স্বামী/স্ত্রী, বয়স {g_age_min}–{g_age_max} বছর)।"
    },
    {
     "id": "gua.09",
     "text": "কাস্টমার কিছুই করেন না (বেকার), তাই জামিনদারের পেশা থাকতে হবে। জামিনদারের পেশা নেই। অনুগ্রহ করে জামিনদার পরিবর্তন করুন।",
     "source": "engine"
    },
    {
     "id": "gua.10",
     "text": "গ্যারান্টার পরিবর্তন করে দিতে হবে। স্টেটমেন্ট এ যার নাম আছে তাকে গ্যারান্টর দিতে হবে। গ্যারান্টার অবশ্যই ফার্স্ট ব্লাড হতে হবে (শুধুমাত্র মা/বাবা/ভাই/বোন/স্বামী/স্ত্রী গ্যারান্টার হতে পারবে) ।",
     "new": true,
     "source": "dump",
     "seen": 2
    }
   ]
  },
  {
   "id": "job",
   "title": "Job holder",
   "kind": "return",
   "items": [
    {
     "id": "job.01",
     "text": "কাস্টমার এর valid job id সাবমিট করুন। পলিসি অনুযায়ী ৫০ হাজার এর বেশি দামি মোবাইল এর ক্ষেত্রে job holder হিসেবে আবেদন করলে Job id দিতে হবে।"
    },
    {
     "id": "job.02",
     "text": "গত ৩ মাসের স্টেটমেন্টে প্রয়োজনীয় লেনদেন পাওয়া যায়নি (ক্যাশ ইন অথবা ক্যাশ আউট মিলিয়ে ১৫,০০০টাকা , অনুগ্রহ করে গ্রাহকের অন্য স্টেটমেন্ট বিকাশ/নগদ/ব্যাংক স্টেটমেন্ট এই এমাউন্টের লেনদেন আছে সেই স্টেটমেন্ট সাবমিট করুন।"
    },
    {
     "id": "job.03",
     "text": "ভ্যালিড জব ডকুমেন্ট দিতে হবে। অথবা {m3_bn_sp} মাসে ৩০ হাজার টাকার উপরে লেনদেন থাকতে হবে। যদি এই গুলা না থাকে তাহলে ৫০ হাজার টাকার দামের মোবাইল নিতে হবে"
    },
    {
     "id": "job.04",
     "text": "Job ID এর দুই পাশের ছবি দেওয়া হয় নি, উভয় পাশের ছবি দিন।"
    },
    {
     "id": "job.05",
     "text": "কাস্টমারের অরিজিনাল জব আইডি কার্ড দিতে হবে, অথবা জব রিলেটেড ডকুমেন্টস, অথবা 40% ডাউনপেমেন্ট করতে হবে, অথবা ৩০ হাজার টাকা লেনদেন আছে এমন স্টেটমেন্ট দিতে হবে, অথবা গ্রাহক প্রয়োজনীয় মানদণ্ড পূরণকারী একটি স্যালারি স্লিপ প্রদান করবে এবং মাসিক বেতন ২৫,০০০ টাকার বেশি হবে, অথবা ৫০ হাজার টাকার নিচের ফোনের জন্য এপ্লাই করুন।\nস্যালারি স্লিপটিকে অবশ্যই নিম্নলিখিত শর্তাবলী পূরণ করতে হবে:\n● গ্রাহকের নিয়োগকর্তা কর্তৃক আনুষ্ঠানিকভাবে ইস্যুকৃত হতে হবে;\n● কোম্পানির অফিসিয়াল সিল বা ব্যবসায়িক সিল থাকতে হবে (হাতে লেখা স্বাক্ষর বা হাতে লেখা সিল গ্রহণযোগ্য নয়);\n●কোম্পানির নাম, কোম্পানির ঠিকানা, যোগাযোগের টেলিফোন নম্বর, কর্মচারীর নাম, পদবি, বেতনের পরিমাণ এবং অন্যান্য প্রাসঙ্গিক চাকরির তথ্য অন্তর্ভুক্ত থাকতে হবে।"
    }
   ]
  },
  {
   "id": "business",
   "title": "Businessman / Rider / Land owner",
   "kind": "return",
   "items": [
    {
     "id": "biz.01",
     "text": "Valid ট্রেড লাইসেন্সের কপি অথবা দোকানের সাইনবোর্ডের ছবি submit করুন। ক্যাশ কাউন্টারে বসা অবস্থায় কাস্টমারের ছবি দিন।"
    },
    {
     "id": "biz.02",
     "text": "অনুগ্রহ করে সাইন বোর্ড সহ দোকানের ছবি Submit দিন। সাইন বোর্ড না থাকলে দোকানের ছবি দিন সাথে cash memo বই সহ cash memo এর ছবি দিন।"
    },
    {
     "id": "biz.03",
     "text": "ট্রেড লাইসেন্স এর মেয়াদ উত্তীর্ণ হয়ে গেছে ,অনুগ্রহ করে রিনিউ ট্রেড লাইসেন্স প্রদান করুন অথবা সাইন বোর্ড সহ দোকানের ছবি submit করুন। ক্যাশ কাউন্টারে বসা অবস্থায় কাস্টমারের ছবি দিন।"
    },
    {
     "id": "biz.04",
     "text": "কাস্টমার একজন ব্যবসায়ী, Businessman হিসেবে আবেদন করুন।"
    },
    {
     "id": "biz.06",
     "text": "কাস্টমার Rider হিসেবে আবেদন করেছেন। পলিসি অনুযায়ী ৫০ হাজার এর বেশি দামি মোবাইল এর ক্ষেত্রে Rider হিসেবে আবেদন করলে ৪০% down payment দিতে হবে। তা না হলে উনি ৫০ হাজার এর নিচের ফোন এর জন্য আবেদন করতে পারবেন।"
    },
    {
     "id": "biz.07",
     "text": "কাস্টমার একজন Land owner হিসেবে আবেদন করেছেন। পলিসি অনুযায়ী ৫০ হাজার এর বেশি দামি মোবাইল এর ক্ষেত্রে land owner হিসেবে আবেদন করলে মাসিক বাড়ি ভাড়া পাওয়ার রশিদ দিতে হবে। (কাস্টমার একজন বাড়ির মালিক এবং উনি বাড়ি ভাড়া পান সেই রশিদ)। তা না হলে কাস্টমার এই ফোন এর জন্য ৪০% downpayment দিয়ে নিতে পারবেন। আর সেটা না পারলে অনুগ্রহ করে ৫০ হাজার এর কমদামি ফোন এর জন্য আবেদন করুন।"
    }
   ]
  },
  {
   "id": "reject",
   "title": "Reject reasons",
   "kind": "reject",
   "items": [
    {
     "id": "rej.01",
     "text": "Rejected due to fake bKash statement. The bKash statement has been edited to include the customer's name. The original statement holder's name is {holder}"
    },
    {
     "id": "rej.02",
     "text": "The customer has a disability and cann't see in one eye"
    },
    {
     "id": "rej.03",
     "text": "Rejected due to fake Nagad statement."
    },
    {
     "id": "rej.04",
     "text": "The customer has a {months}-month overdue loan on PalmPay."
    },
    {
     "id": "rej.05",
     "text": "The customer's NID card has been identified as fake and AI-generated."
    },
    {
     "id": "rej.06",
     "text": "Customer is suspected of fraud. Someone else has spoken as a customer."
    },
    {
     "id": "rej.07",
     "text": "Customer is suspected of fraud. The customer’s NID photo appears to have been changed. The photo on the NID matches the customer’s on-site photo, including the same beard, hairstyle, and clothing."
    },
    {
     "id": "rej.09",
     "text": "Customer is suspected of fraud. No record of the customer's NID was found in the e-Passport verification portal."
    },
    {
     "id": "rej.11",
     "text": "Customer is suspected of fraud. The customer's NID card was edited by changing the parents' names."
    },
    {
     "id": "rej.12",
     "text": "Guarantor is suspected of fraud. The guarantor's NID card was edited by changing the parents' names."
    },
    {
     "id": "rej.13",
     "text": "Guarantor is suspected of fraud. The guarantor's NID is fake. No record of the NID was found on the e-Passport verification portal."
    },
    {
     "id": "rej.14",
     "text": "Customer is suspected of fraud. The customer's PalmPay records have been edited."
    },
    {
     "id": "rej.15",
     "text": "Customer is suspected of fraud. The customer’s NID photo does not match the on-site photos."
    },
    {
     "id": "rej.16",
     "text": "As per the customer voice, the customer does not want to buy this phone anymore."
    },
    {
     "id": "rej.17",
     "text": "Suspected fraud. Guarantor NID card is fake (here guarantor sign / fingerprint doesn't exist). That`s why this application is rejected."
    },
    {
     "id": "rej.18",
     "text": "The required documents were requested multiple times and explained over the phone, but the BP kept resubmitting without providing them. Therefore, the application has been rejected."
    },
    {
     "id": "rej.19",
     "text": "The guarantor’s ears are not visible in the NID card photo. Normally, the ears should be visible in an NID card photo. This indicates that the NID card has been edited."
    },
    {
     "id": "rej.20",
     "text": "The customer identified the grantor as his wife; however, when contacted by phone, the grantor stated that the customer is her brother-in-law. Due to this discrepancy in the relationship information, the application was rejected on suspicion of fraud."
    },
    {
     "id": "rej.21",
     "text": "As per the customer voice , the guarantor is his friend, whereas the guarantor claims to be the customer's aunt's son (Khalato Bhai). As the customer and the guarantor failed to provide consistent information regarding their relationship, the application has been rejected."
    },
    {
     "id": "rej.22",
     "text": "As per the customer voice , the guarantor is his Aunt’s son , whereas the guarantor claims to be the customer's maternal cousin. As the customer and the guarantor failed to provide consistent information regarding their relationship, the application has been rejected."
    },
    {
     "id": "rej.23",
     "text": "Customer is suspected of fraud. The customer's NID card was edited.",
     "source": "engine"
    },
    {
     "id": "rej.24",
     "text": "Guarantor is suspected of fraud. The guarantor's NID card was edited.",
     "source": "engine"
    },
    {
     "id": "rej.25",
     "text": "Rejected due to fake bKash/Nagad statement. The statement has been edited.",
     "source": "engine"
    },
    {
     "id": "rej.26",
     "text": "The customer has an overdue loan on PalmPay.",
     "source": "engine"
    },
    {
     "id": "rej.27",
     "text": "Call information is incorrect or unverifiable - rejected for suspected fraud.",
     "source": "engine"
    },
    {
     "id": "rej.28",
     "text": "As the customer and the guarantor failed to provide consistent information regarding their relationship, the application has been rejected.",
     "source": "engine"
    },
    {
     "id": "rej.29",
     "text": "{who} is in a NOT SERVED category: {category}.",
     "source": "engine"
    },
    {
     "id": "rej.30",
     "text": "Applicant is outside the residential / permanent address area - not served.",
     "source": "engine"
    },
    {
     "id": "rej.31",
     "text": "The customer's age ({age}) is outside the allowed range ({range}).",
     "source": "engine"
    }
   ]
  }
 ]
}'''

TEMPLATES = json.loads(_RAW)

# flat view: id -> {id, section, kind, title, text, ...}
BUILTIN = {}
for _s in TEMPLATES['sections']:
    for _it in _s['items']:
        BUILTIN[_it['id']] = dict(_it, section=_s['id'], kind=_s['kind'], section_title=_s['title'])
