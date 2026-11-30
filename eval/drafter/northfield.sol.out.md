```json
{
  "call": {
    "title": "Northfield Student Builder Grant",
    "organizer": "Not stated in the documents",
    "kind": "grant"
  },
  "deadlines": [
    {
      "id": "submission",
      "label": "Application deadline",
      "local": "2027-01-20T23:59",
      "time_zone": "America/Chicago",
      "doc": "regulations",
      "quote": "The application window closes on 20 January 2027 at 23:59 US Central Time."
    }
  ],
  "eligibility": {
    "countries": {
      "mode": "all"
    },
    "team_min": 1,
    "sources": [
      {
        "field": "countries",
        "doc": "regulations",
        "quote": "Applicants must be currently enrolled undergraduate students at an accredited university or college, in any country, and aged 18 or older on the closing date."
      },
      {
        "field": "team_size",
        "doc": "guide",
        "quote": "Apply alone or as a team; there is no limit on team size."
      }
    ]
  },
  "submission": [
    {
      "id": "project_plan",
      "level": "must",
      "label": "Project plan; length unresolved",
      "doc": "regulations",
      "quote": "Each application includes a project plan of no more than two pages, a budget, and a video introducing the idea."
    },
    {
      "id": "budget",
      "level": "must",
      "label": "Budget",
      "doc": "regulations",
      "quote": "Each application includes a project plan of no more than two pages, a budget, and a video introducing the idea."
    },
    {
      "id": "video",
      "level": "must",
      "label": "Video introducing the idea",
      "doc": "guide",
      "quote": "To apply, send a two-page project plan, a budget, and a short video (any length) describing the idea."
    }
  ],
  "conflicts": [
    {
      "item": "Age: 16–24 versus 18 or older",
      "field": "eligibility",
      "between": [
        {
          "doc": "guide",
          "quote": "Who can apply: Ages 16 to 24."
        },
        {
          "doc": "regulations",
          "quote": "Applicants must be currently enrolled undergraduate students at an accredited university or college, in any country, and aged 18 or older on the closing date."
        }
      ],
      "readings": [
        {
          "doc": "guide",
          "min_age": 16,
          "max_age": 24
        },
        {
          "doc": "regulations",
          "min_age": 18
        }
      ]
    },
    {
      "item": "Student eligibility and admitted high school seniors",
      "field": "eligibility",
      "between": [
        {
          "doc": "guide",
          "quote": "Small grants of USD 1,500 for students who want to build a working prototype over one semester."
        },
        {
          "doc": "regulations",
          "quote": "Applicants must be currently enrolled undergraduate students at an accredited university or college, in any country, and aged 18 or older on the closing date."
        },
        {
          "doc": "faq",
          "quote": "High school seniors may also apply if they have been admitted to a university for the next academic year.\n\nCan international students apply?\nYes. Students at any accredited university or college, in any country, are welcome."
        }
      ],
      "readings": [
        {
          "doc": "guide",
          "student_levels": ["any"]
        },
        {
          "doc": "regulations",
          "student_levels": ["undergraduate"]
        },
        {
          "doc": "faq",
          "student_levels": [
            "high_school_senior",
            "undergraduate",
            "graduate"
          ]
        }
      ]
    },
    {
      "item": "Project plan: two pages versus no more than two",
      "field": "submission",
      "between": [
        {
          "doc": "guide",
          "quote": "To apply, send a two-page project plan, a budget, and a short video (any length) describing the idea."
        },
        {
          "doc": "regulations",
          "quote": "Each application includes a project plan of no more than two pages, a budget, and a video introducing the idea."
        }
      ]
    }
  ]
}
```