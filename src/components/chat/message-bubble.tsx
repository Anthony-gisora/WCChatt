
"use client";

import { useState } from 'react';
import { format } from 'date-fns';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Heart, MessageCircle, Share2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  useFirestore, 
  useUser, 
  useCollection, 
  useMemoFirebase,
  setDocumentNonBlocking,
  deleteDocumentNonBlocking,
  addDocumentNonBlocking
} from '@/firebase';
import { collection, doc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Message {
  id: string;
  text?: string;
  imageUrl?: string;
  senderName: string;
  senderId: string;
  timestamp: any;
}

export function MessageBubble({ message, isOwn }: { message: Message, isOwn: boolean }) {
  const firestore = useFirestore();
  const { user } = useUser();
  const [commentText, setCommentText] = useState('');
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);

  // Subcollection for likes
  const likesQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return collection(firestore, 'messages', message.id, 'likes');
  }, [firestore, message.id]);

  // Subcollection for comments
  const commentsQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return query(
      collection(firestore, 'messages', message.id, 'comments'),
      orderBy('createdAt', 'asc')
    );
  }, [firestore, message.id]);

  const { data: likesData } = useCollection(likesQuery);
  const { data: commentsData } = useCollection(commentsQuery);

  const likes = likesData || [];
  const comments = commentsData || [];

  const isLiked = likes.some(l => l.id === user?.uid);
  const date = message.timestamp?.toDate ? message.timestamp.toDate() : new Date();

  const handleLike = () => {
    if (!user || !firestore || !message.id) return;
    const likeRef = doc(firestore, 'messages', message.id, 'likes', user.uid);
    
    if (isLiked) {
      deleteDocumentNonBlocking(likeRef);
    } else {
      setDocumentNonBlocking(likeRef, {
        userId: user.uid,
        createdAt: serverTimestamp()
      }, { merge: true });
    }
  };

  const handlePostComment = () => {
    if (!user || !commentText.trim() || !firestore || !message.id) return;

    const commentsRef = collection(firestore, 'messages', message.id, 'comments');
    addDocumentNonBlocking(commentsRef, {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: commentText.trim(),
      createdAt: serverTimestamp()
    });

    setCommentText('');
  };

  return (
    <div className="bg-card rounded-3xl shadow-sm border border-border/40 overflow-hidden transition-all hover:shadow-md">
      {/* Update Header */}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 ring-1 ring-primary/10">
            <AvatarImage src={`https://picsum.photos/seed/${message.senderId}/100/100`} />
            <AvatarFallback>{message.senderName?.[0] || 'U'}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <span className="text-sm font-bold leading-none flex items-center gap-1">
              {message.senderName} 
              {isOwn && <span className="bg-primary/10 text-primary text-[9px] px-1.5 py-0.5 rounded-full uppercase tracking-wider">You</span>}
            </span>
            <span className="text-[10px] text-muted-foreground mt-1">
              {format(date, 'd MMM, h:mm a')}
            </span>
          </div>
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground rounded-full">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>

      {/* Update Content */}
      <div className="px-4 pb-2">
        {message.text && (
          <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap mb-4">
            {message.text}
          </p>
        )}
        
        {message.imageUrl && (
          <div className="relative rounded-2xl overflow-hidden mb-4 aspect-video bg-muted group">
            <Image 
              src={message.imageUrl} 
              alt="Update image" 
              fill
              className="object-cover transition-transform duration-500 group-hover:scale-105"
              unoptimized
            />
          </div>
        )}
      </div>

      {/* Engagement Actions */}
      <div className="px-4 py-3 flex items-center justify-between border-t border-border/30 bg-muted/5">
        <div className="flex items-center gap-5">
          <button 
            onClick={handleLike}
            className={cn(
              "flex items-center gap-2 transition-all active:scale-90",
              isLiked ? "text-primary" : "text-muted-foreground hover:text-primary"
            )}
          >
            <Heart className={cn("h-4 w-4 transition-all", isLiked && "fill-current scale-110")} />
            <span className="text-xs font-semibold">{likes.length}</span>
          </button>
          
          <Dialog open={isCommentsOpen} onOpenChange={setIsCommentsOpen}>
            <DialogTrigger asChild>
              <button className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors group">
                <MessageCircle className="h-4 w-4 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-semibold">{comments.length}</span>
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] h-[80vh] flex flex-col p-0 gap-0 rounded-[2.5rem] overflow-hidden">
              <DialogHeader className="p-6 border-b bg-background/50 backdrop-blur-md sticky top-0 z-10">
                <DialogTitle className="text-center font-headline font-bold">Comments</DialogTitle>
              </DialogHeader>
              
              <ScrollArea className="flex-1 p-6">
                <div className="space-y-6">
                  {comments.length === 0 ? (
                    <div className="py-24 text-center opacity-40">
                      <MessageCircle className="h-12 w-12 mx-auto mb-4" />
                      <p className="text-sm font-medium">No comments yet. Start the conversation!</p>
                    </div>
                  ) : (
                    comments.map((comment) => (
                      <div key={comment.id} className="flex gap-4 group">
                        <Avatar className="h-9 w-9 shrink-0 ring-1 ring-primary/5">
                          <AvatarImage src={`https://picsum.photos/seed/${comment.senderId}/80/80`} />
                          <AvatarFallback>{comment.senderName?.[0] || 'U'}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <div className="bg-muted/40 p-3.5 rounded-2xl group-hover:bg-muted/60 transition-colors">
                            <p className="text-xs font-bold mb-1.5 text-primary/80">{comment.senderName}</p>
                            <p className="text-sm leading-relaxed">{comment.text}</p>
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1.5 ml-2 font-medium">
                            {comment.createdAt?.toDate ? format(comment.createdAt.toDate(), 'h:mm a') : 'just now'}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>

              <div className="p-6 border-t bg-background/80 backdrop-blur-md">
                <div className="flex gap-3">
                  <Input 
                    placeholder="Write a comment..." 
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handlePostComment()}
                    className="rounded-full bg-muted/50 border-none focus-visible:ring-primary/20 h-11 px-5"
                  />
                  <Button 
                    size="icon" 
                    className="rounded-full shrink-0 h-11 w-11 shadow-lg shadow-primary/20" 
                    disabled={!commentText.trim()}
                    onClick={handlePostComment}
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </div>
        <button className="text-muted-foreground hover:text-primary transition-all active:scale-90 p-1">
          <Share2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
