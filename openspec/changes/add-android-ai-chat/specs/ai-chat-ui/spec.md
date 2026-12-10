## Purpose

Provides a lightweight chat interface for sending text and camera-captured images to configurable OpenAI-compatible AI endpoints, rendering rich Markdown responses, designed for embedding inside an Android WebView and for use in a browser.

## ADDED Requirements

### Requirement: Send text and camera-captured image messages to AI

The system SHALL allow users to compose messages combining text and at most one camera-captured image, and send them to the configured OpenAI Chat Completions-compatible API endpoint. Image input SHALL be obtained only via the device camera through the HTML file input with capture attribute; there SHALL NOT be a file-picker, drag-and-drop, or paste path for images.

#### Scenario: Send a text-only message
- **WHEN** user types text into the input area and activates the send action
- **THEN** the message is sent to the configured AI endpoint as a user message, and the AI response is displayed in the conversation view

#### Scenario: Send a photo taken with the camera together with text
- **WHEN** user activates the camera capture control, takes a photo using the system camera UI, optionally adds or already has text in the input, and sends
- **THEN** the captured image is converted to a base64 data URL, included in the outbound message in the OpenAI vision content format, and the AI response is displayed

#### Scenario: Image input source is restricted to camera
- **WHEN** the app is running on the Android WebView
- **THEN** no UI affordance exists for selecting a file from storage, dragging an image in, or pasting an image; the only way to attach an image is the camera capture control

### Requirement: Configurable AI endpoint via in-app settings

The system SHALL provide an in-app settings panel where the user can enter and persist AI connection settings (endpoint URL, API key, model name, optional temperature/max_tokens/streaming toggle, context turns). Settings SHALL be persisted in browser storage and applied to subsequent chat calls without code edits.

#### Scenario: Save and use configuration
- **WHEN** user opens the settings panel, enters endpoint/API key/model, and confirms
- **THEN** the configuration is saved and the next chat request uses those values

#### Scenario: Missing or invalid configuration
- **WHEN** the endpoint or API key is empty, or the configured endpoint returns an authentication/HTTP error
- **THEN** the system displays a clear error to the user and does not silently send the message

### Requirement: Render AI responses correctly

The system SHALL render AI responses that contain Markdown (including headings, lists, bold/italic, links, fenced code blocks with syntax highlighting, tables, and images) into their visual representation.

#### Scenario: Render Markdown text
- **WHEN** the AI response contains Markdown-formatted text
- **THEN** it is displayed with the corresponding formatting

#### Scenario: Render code blocks
- **WHEN** the AI response contains a fenced code block
- **THEN** it is displayed in a monospaced block with syntax highlighting and a copy control

#### Scenario: Render images in the AI response
- **WHEN** the AI response contains an image URL or Markdown image syntax
- **THEN** the image is displayed inline

### Requirement: Conversation context across turns

The system SHALL maintain the ongoing conversation in the UI and include prior user/assistant messages (up to a configurable maximum number of turns) when sending each new request.

#### Scenario: Multi-turn conversation
- **WHEN** user sends a second message after receiving a response
- **THEN** both the previous messages and the new message are included in the API request for context

#### Scenario: Streaming response display
- **WHEN** streaming is enabled in settings and the endpoint supports it
- **THEN** the response is displayed incrementally as it arrives

### Requirement: Create and switch sessions

The system SHALL allow creating a new conversation session and switching between existing sessions to view their messages. The active session's messages are rendered in the conversation view; creating a new session starts with an empty conversation.

#### Scenario: Create a new session
- **WHEN** user activates the new-session control
- **THEN** a new empty session is created and becomes active, and the conversation view shows no messages

#### Scenario: Switch to another session
- **WHEN** user selects a different session from the session list
- **THEN** the messages for that session are loaded and displayed, becoming the active session

#### Scenario: New session does not affect existing ones
- **WHEN** user switches back to a previously active session after creating a new one
- **THEN** the original messages are intact
