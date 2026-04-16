# **App Name**: WCChatt

## Core Features:

- User Authentication & Profiles: Users can sign up and log in/out securely using email and password, with their basic profile information (display name, email) visible.
- Real-time Text Messaging: Enable instant sending and receiving of text messages within the chat, displaying message content, sender identity, and a timestamp.
- In-Chat Image Sharing: Allow users to upload and share images directly within the chat interface, using Firebase Storage for hosting and displaying them within the message feed.
- Daily Image Upload Limits & Validation: Enforce a maximum limit of 5 image uploads per user per day, utilizing Firestore security rules for this quota and validating uploaded files to ensure they are images.
- Responsive Chat User Interface: A clean and intuitive chat interface featuring a dynamic message list, a message input field, send button, and an image upload button, all designed for seamless responsiveness across devices.

## Style Guidelines:

- Primary Color: A composed and modern blue (#3399CC) to symbolize clear communication and trust.
- Background Color: A subtle, desaturated bluish-grey (#F0F2F4) to provide a light, airy canvas that is easy on the eyes for extended reading.
- Accent Color: A vibrant yet serene aqua (#5EDDE3) to draw attention to interactive elements and create a contemporary feel.
- Body and Headline Font: 'Inter' (sans-serif) for its high legibility, modern neutrality, and versatility in text-heavy chat interfaces.
- Geometric line icons should be used to maintain a clean, simple, and modern aesthetic consistent with a contemporary chat application.
- The layout should prioritize readability and ease of interaction, featuring distinct message bubbles (left/right alignment), a persistently visible input area, and responsive scaling for all screen sizes.
- Subtle, non-disruptive animations for new message arrivals, sending confirmations, and user interface transitions to enhance the feeling of real-time interaction and fluidity.