---
schemaVersion: tracker-idea/v1
id: youtube-topic-feed-01a28af9-674b-75b7-90ce-ce033cd107ee
title: Custom YouTube feed with nested topic categories
original: We've got a new idea. We're going to make an app that lets us scan,
  create our own custom feed from YouTube videos of topics that only we want.
expansion: >-
  Build an app that discovers videos across all of YouTube and creates a custom
  feed from the user's chosen topics. Support both broad keywords and specific
  interests through nested topic categories. Selecting a parent includes every
  descendant; excluding a subcategory removes that whole branch.


  Suggest categories in a separate view from the video feed. Suggestions change
  the category tree only after user approval. Let the user switch the feed
  between newest first and closest topic match.
concepts:
  - id: youtube-wide-discovery
    text: Discover videos across all of YouTube, not only followed channels.
  - id: custom-topic-feed
    text: Create a custom video feed from topics the user chooses.
  - id: nested-topic-specificity
    text: Support broad keywords and specific interests with nested topic categories.
  - id: include-descendants
    text: Selecting a category includes all its subcategories.
  - id: exclude-subcategory-branches
    text: Allow excluding a subcategory and its entire descendant branch.
  - id: separate-category-suggestions
    text: Show suggested categories in a separate view from the video feed.
  - id: approve-category-changes
    text: Apply suggested changes to the category tree only after user approval.
  - id: switch-feed-order
    text: Allow switching between newest first and closest topic match.
suggestions: []
relationships: []
repository: github.com/zenobi-us/dotfiles
status: open
---

# Custom YouTube feed with nested topic categories

## Idea

An app that discovers videos across all of YouTube and creates a custom feed from the topics you choose.
Discovery is not limited to channels you follow.

## Topics and categories

Topics can be broad keywords or specific interests.
Nested categories let you organize topics by specificity.
Selecting a parent category includes all its subcategories.
Excluding a subcategory removes that whole branch from the feed.

## Category suggestions

The app suggests categories in a separate view from the video feed.
Suggestions change your category tree only after you approve them.

## Feed order

You can switch between two orders:

- Newest first.
- Closest topic match.

## Concept checklist

- [ ] `youtube-wide-discovery`: Discover videos across all of YouTube.
- [ ] `custom-topic-feed`: Create a feed from your chosen topics.
- [ ] `nested-topic-specificity`: Support broad and specific topics through nested categories.
- [ ] `include-descendants`: Include every subcategory when you select a parent.
- [ ] `exclude-subcategory-branches`: Exclude a subcategory and all its descendants.
- [ ] `separate-category-suggestions`: Keep category suggestions separate from the video feed.
- [ ] `approve-category-changes`: Require approval before suggestions change the category tree.
- [ ] `switch-feed-order`: Switch between newest first and closest topic match.
