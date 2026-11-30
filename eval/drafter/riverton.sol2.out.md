```json
{
  "call": {
    "title": "Riverton Open Data Challenge",
    "organizer": "City of Riverton, Colorado",
    "kind": "challenge"
  },
  "precedence": {
    "doc": "rules",
    "quote": "In case of conflict between these rules and any other challenge material, these rules govern."
  },
  "deadlines": [
    {
      "id": "submission",
      "label": "Submission deadline",
      "local": "2027-03-15T12:00",
      "time_zone": "America/Los_Angeles",
      "doc": "rules",
      "quote": "Entries are accepted from January 10, 2027 until March 15, 2027 at 12:00 PM Pacific Time."
    }
  ],
  "eligibility": {
    "min_age": 0,
    "guardian_consent_under": 18,
    "countries": {
      "mode": "only",
      "list": ["US"],
      "subregions_only": ["US-CO"],
      "region_names": [
        {
          "code": "US-CO",
          "name": "Colorado"
        }
      ]
    },
    "team_max": 5,
    "new_projects_only": true,
    "sources": [
      {
        "field": "age",
        "doc": "rules",
        "quote": "There is no minimum age; entrants under 18 need written consent from a parent or guardian."
      },
      {
        "field": "guardian",
        "doc": "rules",
        "quote": "There is no minimum age; entrants under 18 need written consent from a parent or guardian."
      },
      {
        "field": "countries",
        "doc": "rules",
        "quote": "Entrants must reside in the State of Colorado at the time of entry."
      },
      {
        "field": "team_size",
        "doc": "rules",
        "quote": "Teams may have up to five (5) members, and every member must meet these conditions."
      },
      {
        "field": "new_projects",
        "doc": "rules",
        "quote": "Projects must be started during the entry period. Pre-existing projects will not be accepted."
      }
    ]
  },
  "submission": [
    {
      "id": "working_link",
      "level": "must",
      "label": "Working link",
      "doc": "rules",
      "quote": "Each entry includes a working link, a public code repository, and a demonstration video of less than three (3) minutes."
    },
    {
      "id": "repository",
      "level": "must",
      "label": "Public code repository",
      "doc": "rules",
      "quote": "Each entry includes a working link, a public code repository, and a demonstration video of less than three (3) minutes."
    },
    {
      "id": "video",
      "level": "must",
      "label": "Demo video under 3 minutes",
      "doc": "rules",
      "quote": "Each entry includes a working link, a public code repository, and a demonstration video of less than three (3) minutes."
    }
  ],
  "conflicts": [
    {
      "item": "Eligible places of residence",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "All countries/territories"
        },
        {
          "doc": "rules",
          "quote": "Entrants must reside in the State of Colorado at the time of entry."
        }
      ],
      "readings": [
        {
          "doc": "overview",
          "countries": {
            "mode": "all"
          }
        },
        {
          "doc": "rules",
          "countries": {
            "mode": "only",
            "list": ["US"],
            "subregions_only": ["US-CO"],
            "region_names": [
              {
                "code": "US-CO",
                "name": "Colorado"
              }
            ]
          }
        }
      ]
    },
    {
      "item": "New or existing projects",
      "field": "eligibility",
      "between": [
        {
          "doc": "overview",
          "quote": "Your project can be new or extend something you already have."
        },
        {
          "doc": "rules",
          "quote": "Projects must be started during the entry period. Pre-existing projects will not be accepted."
        }
      ],
      "readings": [
        {
          "doc": "overview",
          "new_projects_only": false
        },
        {
          "doc": "rules",
          "new_projects_only": true
        }
      ]
    }
  ]
}
```