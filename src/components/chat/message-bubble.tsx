
"use client";

import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Image from 'next/image';

interface Message {
  text?: string;
  imageUrl?: string;
  senderName: string;
  senderId: string;
  timestamp: any;
}

export function MessageBubble({ message, isOwn }: { message: Message, isOwn: boolean }) {
  const date = message.timestamp?.toDate ? message.timestamp.toDate() : new Date();
  
  return (
    <div className={cn(
      "flex flex-col mb-4",
      isOwn ? "items-end" : "items-start"
    )}>
      <div className={cn(
        "max-w-[85%] md:max-w-[70%] group",
        isOwn ? "items-end" : "items-start"
      )}>
        <div className="flex items-center gap-2 mb-1 px-1">
          {!isOwn && <span className="text-xs font-bold text-primary">{message.senderName}</span>}
          <span className="text-[10px] text-muted-foreground font-medium">
            {format(date, 'h:mm a')}
          </span>
          {isOwn && <span className="text-xs font-bold text-muted-foreground/60">You</span>}
        </div>
        
        <div className={cn(
          "relative p-3 md:p-4 rounded-2xl shadow-sm transition-all",
          isOwn 
            ? "bg-primary text-primary-foreground rounded-tr-none" 
            : "bg-card text-foreground rounded-tl-none border border-border"
        )}>
          {message.imageUrl && (
            <div className="mb-2 relative rounded-lg overflow-hidden border border-black/5 aspect-auto">
              <Image 
                src={message.imageUrl} 
                alt="Shared image" 
                width={400} 
                height={300}
                className="max-w-full h-auto object-cover rounded-md"
                unoptimized
              />
            </div>
          )}
          {message.text && (
            <p className="text-sm md:text-base leading-relaxed whitespace-pre-wrap break-words">
              {message.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
