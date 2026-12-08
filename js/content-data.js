/* Generated from content/*.json. Do not edit by hand.
   Refresh with: node scripts/check-content.js --write */
window.GAG_CONTENT = {
  "categories": [
    {
      "id": "furniture",
      "label": "Furniture"
    },
    {
      "id": "clothing",
      "label": "Clothing"
    },
    {
      "id": "kids",
      "label": "Kids & baby"
    },
    {
      "id": "kitchen",
      "label": "Kitchen"
    },
    {
      "id": "tools",
      "label": "Tools"
    },
    {
      "id": "sports",
      "label": "Sports",
      "note": "Includes golf clubs."
    },
    {
      "id": "electronics",
      "label": "Electronics"
    },
    {
      "id": "books",
      "label": "Books"
    },
    {
      "id": "other",
      "label": "Other"
    }
  ],
  "conditions": [
    {
      "id": "like-new",
      "label": "Like new",
      "offers": true,
      "requests": true
    },
    {
      "id": "good",
      "label": "Good",
      "offers": true,
      "requests": true
    },
    {
      "id": "fair",
      "label": "Fair",
      "offers": true,
      "requests": true
    },
    {
      "id": "parts",
      "label": "For parts",
      "offers": true,
      "requests": true
    },
    {
      "id": "any",
      "label": "Any condition is fine",
      "offers": false,
      "requests": true
    }
  ],
  "config": {
    "defaultTheme": "rtr",
    "themes": [
      "rtr",
      "harbour",
      "night",
      "clubs"
    ],
    "listingsPerDevicePerDay": 8,
    "contactsPerDevicePerDay": 12,
    "reportsToHide": 3,
    "defaultTown": "Falmouth, MA",
    "maxPriceDollars": 5000,
    "wdyhDeedUrl": "https://healthandwellnessmaps.com/who-did-you-help/",
    "deedType": "gave-items",
    "golfDeedType": "golf-clubs",
    "clubsUrl": "https://clubsforlove.com/"
  },
  "profanity": {
    "terms": [
      "asshole",
      "bastard",
      "bitch",
      "bullshit",
      "crap",
      "damn",
      "dick",
      "faggot",
      "fuck",
      "fucking",
      "nigger",
      "nigga",
      "retard",
      "shit",
      "slut"
    ]
  },
  "prohibited": {
    "summary": "Weapons, drugs, alcohol, medications, recalled items, and live animals are not allowed.",
    "groups": [
      {
        "id": "weapons",
        "label": "Weapons",
        "terms": [
          "firearm",
          "gun",
          "rifle",
          "pistol",
          "handgun",
          "ammunition",
          "ammo",
          "taser",
          "switchblade",
          "explosive"
        ]
      },
      {
        "id": "drugs",
        "label": "Drugs",
        "terms": [
          "marijuana",
          "cannabis",
          "cocaine",
          "heroin",
          "fentanyl",
          "meth",
          "weed"
        ]
      },
      {
        "id": "alcohol",
        "label": "Alcohol",
        "terms": [
          "alcohol",
          "beer",
          "wine",
          "liquor",
          "booze",
          "vodka",
          "whiskey",
          "whisky",
          "rum",
          "tequila"
        ]
      },
      {
        "id": "medications",
        "label": "Medications",
        "terms": [
          "medication",
          "prescription",
          "pharmacy",
          "antibiotic",
          "insulin"
        ]
      },
      {
        "id": "recalled",
        "label": "Recalled items",
        "terms": [
          "recalled"
        ]
      },
      {
        "id": "animals",
        "label": "Live animals",
        "terms": [
          "live animal",
          "puppy",
          "kitten",
          "pet for sale"
        ]
      }
    ]
  },
  "samples": [
    {
      "id": "sample-table",
      "kind": "offer",
      "title": "Solid oak side table",
      "category": "furniture",
      "condition": "good",
      "town": "Falmouth, MA",
      "priceCents": null,
      "pickup": "I can meet at the Falmouth library parking lot.",
      "displayName": "Maya",
      "daysAgo": 1,
      "demoInbox": true,
      "deedKey": "8f3c1a20-6b4e-4d1a-9c77-0a1b2c3d4e5f"
    },
    {
      "id": "sample-bike",
      "kind": "offer",
      "title": "Child's 20-inch bike",
      "category": "kids",
      "condition": "good",
      "town": "Barnstable, MA",
      "priceCents": 3500,
      "pickup": "Meet at a Hyannis village green parking lot. Cash or a simple handoff.",
      "displayName": "Chris",
      "daysAgo": 2,
      "deedKey": "1a2b3c4d-5e6f-4071-8a2b-3c4d5e6f7081"
    },
    {
      "id": "sample-bike-need",
      "kind": "request",
      "title": "Looking for a child's bike",
      "category": "kids",
      "condition": "any",
      "town": "Barnstable, MA",
      "priceCents": null,
      "pickup": "I can pick up in Hyannis or somewhere public nearby.",
      "displayName": "A neighbor",
      "daysAgo": 1,
      "deedKey": "2b3c4d5e-6f70-4182-9b3c-4d5e6f708192"
    },
    {
      "id": "sample-books",
      "kind": "offer",
      "title": "Box of picture books",
      "category": "books",
      "condition": "good",
      "town": "Mashpee, MA",
      "priceCents": null,
      "pickup": "Free. Meet outside the Mashpee library.",
      "displayName": "June",
      "daysAgo": 3,
      "deedKey": "3c4d5e6f-7081-4293-ac4d-5e6f708192a3"
    },
    {
      "id": "sample-books-need",
      "kind": "request",
      "title": "Chapter books for an elementary reader",
      "category": "books",
      "condition": "any",
      "town": "Mashpee, MA",
      "priceCents": null,
      "pickup": "Any gentle used books are welcome. Public meetup in Mashpee.",
      "displayName": "A neighbor",
      "daysAgo": 2,
      "deedKey": "4d5e6f70-8192-43a4-bd5e-6f708192a3b4"
    },
    {
      "id": "sample-clubs",
      "kind": "offer",
      "title": "A set of golf clubs",
      "category": "sports",
      "condition": "good",
      "town": "Dennis, MA",
      "priceCents": 4000,
      "pickup": "I can meet in Dennis. If these should be given rather than sold, Clubs for Love can find them a home.",
      "displayName": "Pat",
      "daysAgo": 4,
      "deedKey": "5e6f7081-92a3-44b5-8e6f-708192a3b4c5"
    },
    {
      "id": "sample-coats",
      "kind": "request",
      "title": "Winter coats, adult medium",
      "category": "clothing",
      "condition": "any",
      "town": "Yarmouth, MA",
      "priceCents": null,
      "pickup": "Clean coats for a household getting through the cold months. Public meetup.",
      "displayName": "A neighbor",
      "daysAgo": 2,
      "deedKey": "6f708192-a3b4-45c6-9f70-8192a3b4c5d6"
    },
    {
      "id": "sample-pan",
      "kind": "offer",
      "title": "Stainless frying pan",
      "category": "kitchen",
      "condition": "good",
      "town": "Orleans, MA",
      "priceCents": null,
      "pickup": "Free. Meet at the Orleans market parking lot.",
      "displayName": "Robin",
      "daysAgo": 5,
      "deedKey": "708192a3-b4c5-46d7-8071-92a3b4c5d6e7"
    },
    {
      "id": "sample-pans-need",
      "kind": "request",
      "title": "A couple of pots and a frying pan",
      "category": "kitchen",
      "condition": "fair",
      "town": "Provincetown, MA",
      "priceCents": null,
      "pickup": "Setting up a small kitchen. I can meet somewhere public in Provincetown.",
      "displayName": "A neighbor",
      "daysAgo": 3,
      "deedKey": "8192a3b4-c5d6-47e8-9182-a3b4c5d6e7f8"
    },
    {
      "id": "sample-tools",
      "kind": "offer",
      "title": "A hammer and two screwdrivers",
      "category": "tools",
      "condition": "fair",
      "town": "Sandwich, MA",
      "priceCents": null,
      "pickup": "Basic hand tools, free. Meet at a Sandwich parking lot.",
      "displayName": "Lee",
      "daysAgo": 6,
      "deedKey": "92a3b4c5-d6e7-48f9-a293-b4c5d6e7f809"
    },
    {
      "id": "sample-lamp",
      "kind": "offer",
      "title": "Small desk lamp",
      "category": "electronics",
      "condition": "like-new",
      "town": "Chatham, MA",
      "priceCents": null,
      "pickup": "It works. Meet in Chatham, somewhere public.",
      "displayName": "A neighbor",
      "daysAgo": 4,
      "deedKey": "a3b4c5d6-e7f8-490a-b3a4-c5d6e7f8091a"
    }
  ],
  "sites": [
    {
      "name": "Health and Wellness Maps",
      "href": "https://healthandwellnessmaps.com/",
      "note": "The map these projects live beside."
    },
    {
      "name": "Who Did You Help?",
      "href": "https://healthandwellnessmaps.com/who-did-you-help/",
      "note": "Log a giveaway as a deed."
    },
    {
      "name": "Give & Get Cape Cod",
      "href": "./",
      "here": true
    },
    {
      "name": "Clubs for Love",
      "href": "https://clubsforlove.com/",
      "note": "New homes for donated golf clubs."
    },
    {
      "name": "Root to Rise",
      "href": "https://roottorisema.org/",
      "note": "Recovery cafe and community in Falmouth."
    }
  ],
  "strings": {
    "tagline": "Usable things, passed along on Cape Cod.",
    "lede": "Offer what you can spare, or ask for what you need. Free or a fair price. No fees, no accounts.",
    "sampleBanner": "Sample listings are marked Sample, plus anything you save in this browser. Phone numbers and email addresses are not on the cards.",
    "remoteBanner": "Live board. Listings that pass the filter show right away. A phone number or email is shared only after the person who posted approves an ask.",
    "syncBanner": "The shared board didn’t load. What you see is saved in this browser, including samples.",
    "loadingBanner": "Loading the board…",
    "safety": "Meet in a public place. Don’t post a home address. In an emergency, call 911.",
    "prohibited": "This board can’t list weapons, drugs, alcohol, medications, recalled items, or live animals.",
    "pii": "Leave phone numbers, email addresses, and street addresses out of the description. A private contact stays off the board until you approve an ask.",
    "contactSaved": "Your ask was saved. The person who posted this approves before any phone or email is shared. Nothing on the card shows a contact.",
    "contactWaiting": "Waiting for the lister. Your phone or email is not on the public card.",
    "contactApproved": "Approved. The contact below is only in this private list on your device.",
    "emptyBoard": "Nothing on the board matches. Try another town, or post what you have or what you need.",
    "pointsNote": "Giving something away, or filling a request, can count on Who Did You Help. Points are a personal record of showing up. They are not a donation and they do not raise money.",
    "privacyNote": "Your phone or email is stored for this listing and is never printed on the board. You approve each ask before it is revealed.",
    "alcoholNote": "This is a recovery-friendly board. Please don’t list alcohol, or anything meant for drinking it.",
    "coordinator": "The message goes to the person who posted the listing. This button does not publish anyone’s phone number or email."
  },
  "towns": [
    {
      "id": "Bourne, MA",
      "label": "Bourne"
    },
    {
      "id": "Sandwich, MA",
      "label": "Sandwich"
    },
    {
      "id": "Falmouth, MA",
      "label": "Falmouth"
    },
    {
      "id": "Mashpee, MA",
      "label": "Mashpee"
    },
    {
      "id": "Barnstable, MA",
      "label": "Barnstable (Hyannis)",
      "aliases": [
        "Hyannis",
        "Centerville",
        "Osterville",
        "Cotuit"
      ]
    },
    {
      "id": "Yarmouth, MA",
      "label": "Yarmouth"
    },
    {
      "id": "Dennis, MA",
      "label": "Dennis"
    },
    {
      "id": "Harwich, MA",
      "label": "Harwich"
    },
    {
      "id": "Brewster, MA",
      "label": "Brewster"
    },
    {
      "id": "Chatham, MA",
      "label": "Chatham"
    },
    {
      "id": "Orleans, MA",
      "label": "Orleans"
    },
    {
      "id": "Eastham, MA",
      "label": "Eastham"
    },
    {
      "id": "Wellfleet, MA",
      "label": "Wellfleet"
    },
    {
      "id": "Truro, MA",
      "label": "Truro"
    },
    {
      "id": "Provincetown, MA",
      "label": "Provincetown"
    }
  ]
};
