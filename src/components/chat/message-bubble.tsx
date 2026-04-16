"use client";

import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Heart, MessageCircle, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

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
    <div className="bg-card rounded-3xl shadow-sm border border-border/40 overflow-hidden mb-6 transition-all hover:shadow-md">
      {/* Card Header */}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10">
            <AvatarImage src={`https://picsum.photos/seed/${message.senderId}/100/100`} />
            <AvatarFallback>{message.senderName[0]}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none">{message.senderName} {isOwn && <span className="text-primary text-[10px] ml-1">(You)</span>}</span>
            <span className="text-[10px] text-muted-foreground mt-1">
              {format(date, 'd MMM, h:mm a')}
            </span>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>

      {/* Card Content */}
      <div className="px-4 pb-2">
        {message.text && (
          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap mb-3">
            {message.text}
          </p>
        )}
        
        {message.imageUrl && (
          <div className="relative rounded-2xl overflow-hidden mb-3 aspect-video">
            <Image 
              src={message.imageUrl} 
              alt="Shared update" 
              fill
              className="object-cover"
              unoptimized
            />
          </div>
        )}
      </div>

      {/* Card Footer - Decorative for UI fidelity */}
      <div className="px-4 py-3 flex items-center justify-between border-t border-border/30 bg-muted/5">
        <div className="flex items-center gap-4">
          <button className="flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors">
            <Heart className="h-4 w-4" />
            <span className="text-xs font-medium">25 likes</span>
          </button>
          <button className="flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors">
            <MessageCircle className="h-4 w-4" />
            <span className="text-xs font-medium">13 comments</span>
          </button>
        </div>
        <button className="text-muted-foreground hover:text-primary transition-colors">
          <Share2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
