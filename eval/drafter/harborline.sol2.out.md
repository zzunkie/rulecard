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
      "list": [
        "BR",
        "RU",
        "CU",
        "IR",
        "KP"
      ],
      "subregions_excluded": [
        "CA-QC",
        "UA-43"
      ],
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
      "Household members of Harborline Foundation employees"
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
      }
    ]
  },
  "submission": [
    {
      "id": "project",
      "level": "must",
      "label": "Working project link, free for judges until judging ends",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "repository",
      "level": "must",
      "label": "Public code repository with an open source license",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "video",
      "level": "must",
      "label": "Public YouTube demo video under 3 minutes",
      "doc": "rules",
      "quote": "Each entry must include: (a) a link to a working project that judges can open free of charge until judging ends; (b) a public code repository with an open source license; (c) a demonstration video of less than three (3) minutes, uploaded to YouTube and publicly visible; and (d) a written description."
    },
    {
      "id": "description",
      "level": "must",
      "label": "Short written description of the project and whom it helps",
      "doc": "overview",
      "quote": "A short written description of what the project does and who it helps."
    },
    {
      "id": "video_entrant_explanation",
      "level": "should",
      "label": "Entrant explaining the project in the video",
      "doc": "rules",
      "quote": "The video should include the entrant explaining the project."
    },
    {
      "id": "video_explanation_not_ai",
      "level": "must",
      "label": "Any entrant explanation must not be AI generated",
      "doc": "overview",
      "quote": "The video must include the entrant explaining the project (not AI generated)."
    },
    {
      "id": "language",
      "level": "must",
      "label": "All materials in English or with an English translation",
      "doc": "rules",
      "quote": "All materials must be in English or include an English translation."
    }
  ],
  "conflicts": [
    {
      "item": "Submission deadline",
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
      "item": "Minimum age",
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
      "item": "Entrant explanation in video: required versus recommended",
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
    }
  ]
}
```