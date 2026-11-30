```json
{
  "call": {
    "title": "Harborline Climate Hack",
    "organizer": "Harborline Foundation",
    "kind": "hackathon"
  },
  "precedence": {
    "doc": "rules",
    "quote": "If anything on the Hackathon website, the submission form or in announcements differs from these Official Rules, these Official Rules prevail."
  },
  "deadlines": [
    {
      "id": "submission_opens",
      "label": "Submission period opens",
      "local": "2026-12-01T09:00",
      "time_zone": "America/New_York",
      "doc": "rules",
      "quote": "The Submission Period begins on December 1, 2026 at 9:00 AM Eastern Time and ends on February 1, 2027 at 5:00 PM Eastern Time."
    },
    {
      "id": "submission",
      "label": "Submission deadline",
      "local": "2027-02-01T17:00",
      "time_zone": "America/New_York",
      "doc": "rules",
      "quote": "The Submission Period begins on December 1, 2026 at 9:00 AM Eastern Time and ends on February 1, 2027 at 5:00 PM Eastern Time."
    }
  ],
  "eligibility": {
    "min_age": 18,
    "countries": {
      "mode": "all_except",
      "list": ["BR", "RU", "CU", "IR", "KP"],
      "subregions_excluded": ["CA-QC", "UA-43"],
      "region_names": [
        {
          "code": "CA-QC",
          "name": "Quebec"
        },
        {
          "code": "UA-43",
          "name": "Crimea"
        }
      ]
    },
    "team_min": 1,
    "team_max": 4,
    "excluded_groups": [
      "Employees of the Harborline Foundation",
      "Members of Harborline Foundation employees' households",
      "Residents of any other country or region subject to comprehensive United States sanctions"
    ],
    "sources": [
      {
        "field": "age",
        "doc": "rules",
        "quote": "The Hackathon is open to individuals who are at least 18 years old at the time of entry, and to teams of up to four (4) such individuals."
      },
      {
        "field": "countries",
        "doc": "rules",
        "quote": "The Hackathon is not open to residents of Brazil, the Canadian province of Quebec, Russia, Crimea, Cuba, Iran, North Korea, or any other country or region subject to comprehensive United States sanctions."
      },
      {
        "field": "team_size",
        "doc": "rules",
        "quote": "The Hackathon is open to individuals who are at least 18 years old at the time of entry, and to teams of up to four (4) such individuals."
      },
      {
        "field": "excluded_groups",
        "doc": "rules",
        "quote": "Employees of the Harborline Foundation and members of their households may not enter."
      },
      {
        "field": "excluded_groups",
        "doc": "rules",
        "quote": "The Hackathon is not open to residents of Brazil, the Canadian province of Quebec, Russia, Crimea, Cuba, Iran, North Korea, or any other country or region subject to comprehensive United States sanctions."
      }
    ]
  },
  "submission": [
    {
      "id": "project",
      "level": "must",
      "label": "Working project link, free through judging",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "repository",
      "level": "must",
      "label": "Public repository with open source license",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "video",
      "level": "must",
      "label": "Public YouTube demo under 3 minutes",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "description",
      "level": "must",
      "label": "Written description",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "entrant_explanation",
      "level": "should",
      "label": "Entrant explaining the project in video",
      "doc": "rules",
      "quote": "The video should include the entrant explaining the project."
    },
    {
      "id": "language",
      "level": "must",
      "label": "English materials or English translation",
      "doc": "rules",
      "quote": "All materials must be in English or include an English translation."
    }
  ],
  "conflicts": [
    {
      "item": "Submission window and closing time",
      "field": "deadlines",
      "between": [
        {
          "doc": "overview",
          "quote": "Deadline: Feb 1, 2027 @ 11:45pm EST"
        },
        {
          "doc": "rules",
          "quote": "The Submission Period begins on December 1, 2026 at 9:00 AM Eastern Time and ends on February 1, 2027 at 5:00 PM Eastern Time."
        }
      ]
    },
    {
      "item": "Local age of majority versus age 18",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "Above legal age of majority in country of residence"
        },
        {
          "doc": "rules",
          "quote": "The Hackathon is open to individuals who are at least 18 years old at the time of entry, and to teams of up to four (4) such individuals."
        }
      ],
      "readings": [
        {
          "doc": "overview"
        },
        {
          "doc": "rules",
          "min_age": 18
        }
      ]
    },
    {
      "item": "Undefined standard exceptions versus specified residence exclusions",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "All countries/territories, excluding standard exceptions"
        },
        {
          "doc": "rules",
          "quote": "The Hackathon is not open to residents of Brazil, the Canadian province of Quebec, Russia, Crimea, Cuba, Iran, North Korea, or any other country or region subject to comprehensive United States sanctions."
        }
      ],
      "readings": [
        {
          "doc": "overview"
        },
        {
          "doc": "rules",
          "countries": {
            "mode": "all_except",
            "list": ["BR", "RU", "CU", "IR", "KP"],
            "subregions_excluded": ["CA-QC", "UA-43"],
            "region_names": [
              {
                "code": "CA-QC",
                "name": "Quebec"
              },
              {
                "code": "UA-43",
                "name": "Crimea"
              }
            ]
          }
        }
      ]
    },
    {
      "item": "Team limit stated only in Official Rules",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "Work alone or in a team."
        },
        {
          "doc": "rules",
          "quote": "The Hackathon is open to individuals who are at least 18 years old at the time of entry, and to teams of up to four (4) such individuals."
        }
      ],
      "readings": [
        {
          "doc": "overview",
          "team_min": 1
        },
        {
          "doc": "rules",
          "team_min": 1,
          "team_max": 4
        }
      ]
    },
    {
      "item": "Employee and household exclusion stated only in Official Rules",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "Who can participate\n- Above legal age of majority in country of residence\n- All countries/territories, excluding standard exceptions"
        },
        {
          "doc": "rules",
          "quote": "Employees of the Harborline Foundation and members of their households may not enter."
        }
      ],
      "readings": [
        {
          "doc": "overview"
        },
        {
          "doc": "rules"
        }
      ]
    },
    {
      "item": "Free project access through judging stated only in Official Rules",
      "field": "submission",
      "between": [
        {
          "doc": "overview",
          "quote": "A link to your working project, hosted where judges can open it."
        },
        {
          "doc": "rules",
          "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
        }
      ]
    },
    {
      "item": "Public video visibility stated only in Official Rules",
      "field": "submission",
      "between": [
        {
          "doc": "overview",
          "quote": "A demo video, under 3 minutes, uploaded to YouTube."
        },
        {
          "doc": "rules",
          "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
        }
      ]
    },
    {
      "item": "Entrant explanation: must and not AI generated versus should",
      "field": "submission",
      "between": [
        {
          "doc": "overview",
          "quote": "The video must include the entrant explaining the project (not AI generated)."
        },
        {
          "doc": "rules",
          "quote": "The video should include the entrant explaining the project."
        }
      ]
    },
    {
      "item": "Description length and content specified only in Overview",
      "field": "submission",
      "between": [
        {
          "doc": "overview",
          "quote": "A short written description of what the project does and who it helps."
        },
        {
          "doc": "rules",
          "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
        }
      ]
    },
    {
      "item": "English or translation requirement stated only in Official Rules",
      "field": "submission",
      "between": [
        {
          "doc": "overview",
          "quote": "## What to submit\n\n- A link to your working project, hosted where judges can open it.\n- A public code repository with an open source license.\n- A demo video, under 3 minutes, uploaded to YouTube. The video must include the entrant explaining the project (not AI generated).\n- A short written description of what the project does and who it helps."
        },
        {
          "doc": "rules",
          "quote": "All materials must be in English or include an English translation."
        }
      ]
    },
    {
      "item": "Judging panel and equal weights stated only in Official Rules",
      "field": "other",
      "between": [
        {
          "doc": "overview",
          "quote": "Projects are judged on impact for coastal communities, technical quality, design, and originality."
        },
        {
          "doc": "rules",
          "quote": "Entries are judged by a panel on four equally weighted criteria: Impact for coastal communities; Technical quality; Design; Originality."
        }
      ]
    },
    {
      "item": "Prize currency, public vote and one-prize limit clarified in Official Rules",
      "field": "other",
      "between": [
        {
          "doc": "overview",
          "quote": "- First place: $6,000\n- Second place: $3,000\n- Community choice: $1,000"
        },
        {
          "doc": "rules",
          "quote": "First place: USD 6,000. Second place: USD 3,000. Community choice: USD 1,000, decided by public vote. An entry can win one prize at most."
        }
      ]
    }
  ]
}
```