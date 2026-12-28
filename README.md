# Which comes first

A small system for ranking a personal backlog in Jira by comparing two things at a time. You make every comparison; no model answers one for you.

1. **Brain dump** (`skills/brain-dump`): talk, approve the list, and items go into Jira.
2. **Rank** (`app`): swipe toward the item you'd do first. The order is saved as the backlog's rank.
3. **Why-ladder** (`skills/why-ladder`): find the real reason behind an item and write its story.
4. **Sprint-ready** (`skills/sprint-ready`): break the top items into sprint-sized stories.

There is no server and no separate database. Jira holds the items, the rank and the swipes.

## How ranking works

- The first ten items are sorted by binary insertion. Number 10 becomes the **anchor**.
- Every other item faces the anchor. If it loses, it sinks after one swipe. If it wins, a few more swipes place it.
- The anchor stays the same item until the list grows to 15. Then the list is cut to ten and the new number 10 takes over.
- Past 100 items there is a second anchor. An item beyond number 100 faces it first; a loss sinks it, and it isn't asked about again unless you choose "Ask again". This anchor resets after 50 winners.
- Answers that follow from earlier swipes are never asked.
- An epic is one card. Its next open story takes its place in the backlog. Items in progress aren't ranked, and past-due items start left out.

Swipes are saved as a log in a property on your own Jira user, so two people can rank the same backlog without mixing their answers. The backlog has one rank, so the last person to save sets it.

## Set up

The page is a Claude artifact that uses the viewer's own Atlassian connector.

1. Copy `app/config.example.js` to `app/config.js` and set your site and project. It is git-ignored.
2. Ask Claude to publish `index.html`, `engine.js` and `config.js` as an artifact, and to declare the `mcp` capability for the connector with these tools: `searchJiraIssuesUsingJql`, `editJiraIssue`, `atlassianUserInfo`, `executeRead`, `executeWrite`.
3. Add the three skills to Claude.

Each person needs their own copy of the page and their own connector. Without a connection, the page offers sample items.

## Test

    node --test
