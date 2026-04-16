
"use client";

import { useState } from 'react';
import { format } from 'date-fns';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Heart, MessageCircle, Share2, Send, UserPlus, Star, MessageSquare } from 'lucide-react';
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
import { collection, doc, serverTimestamp, query, orderBy, where, addDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';

interface Message {
  id: string;
  text?: string;
  imageUrl?: string;
  senderName: string;
  senderId: string;
  timestamp: any;
}

export function MessageBubble({ message, isOwn, isFriend, onChatDirect }: { message: Message, isOwn: boolean, isFriend?: boolean, onChatDirect?: () => void }) {
  const firestore = useFirestore();
  const { user } = useUser();
  const { toast } = useToast();
  const [commentText, setCommentText] = useState('');
  const [specialMsgText, setSpecialMsgText] = useState('');
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [isSpecialOpen, setIsSpecialOpen] = useState(false);
  const [isSpecialListOpen, setIsSpecialListOpen] = useState(false);

  // Subcollection data
  const likesQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return collection(firestore, 'messages', message.id, 'likes');
  }, [firestore, message.id]);

  const commentsQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return query(collection(firestore, 'messages', message.id, 'comments'), orderBy('createdAt', 'asc'));
  }, [firestore, message.id]);

  const specialRequestsQuery = useMemoFirebase(() => {
    if (!firestore || !message.id) return null;
    return query(collection(firestore, 'messages', message.id, 'specialRequests'), where('status', '==', 'accepted'));
  }, [firestore, message.id]);

  const { data: likesData } = useCollection(likesQuery);
  const { data: commentsData } = useCollection(commentsQuery);
  const { data: specialData } = useCollection(specialRequestsQuery);

  const likes = likesData || [];
  const comments = commentsData || [];
  const specialMessages = specialData || [];

  const isLiked = likes.some(l => l.id === user?.uid);
  const hasSpecial = specialMessages.length > 0;
  const date = message.timestamp?.toDate ? message.timestamp.toDate() : new Date();

  const handleLike = () => {
    if (!user || !firestore || !message.id) return;
    const likeRef = doc(firestore, 'messages', message.id, 'likes', user.uid);
    isLiked ? deleteDocumentNonBlocking(likeRef) : setDocumentNonBlocking(likeRef, { userId: user.uid, createdAt: serverTimestamp() }, { merge: true });
  };

  const handlePostComment = () => {
    if (!user || !commentText.trim() || !firestore || !message.id) return;
    addDocumentNonBlocking(collection(firestore, 'messages', message.id, 'comments'), {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: commentText.trim(),
      createdAt: serverTimestamp()
    });
    setCommentText('');
  };

  const handleAddFriend = () => {
    if (!user || !firestore || isOwn || isFriend) return;
    const notifRef = collection(firestore, 'users', message.senderId, 'notifications');
    addDocumentNonBlocking(notifRef, {
      type: 'friend_request',
      fromId: user.uid,
      fromName: user.displayName || 'Someone',
      createdAt: serverTimestamp()
    });
    toast({ title: "Friend Request Sent", description: `You sent a request to ${message.senderName}.` });
  };

  const handleSendSpecial = () => {
    if (!user || !firestore || !specialMsgText.trim() || isOwn) return;
    
    // Create special request sub-doc
    const requestRef = collection(firestore, 'messages', message.id, 'specialRequests');
    addDoc(requestRef, {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: specialMsgText.trim(),
      status: 'pending',
      createdAt: serverTimestamp()
    }).then((docRef) => {
      // Create notification for post owner
      const notifRef = collection(firestore, 'users', message.senderId, 'notifications');
      addDocumentNonBlocking(notifRef, {
        type: 'special_message',
        fromId: user.uid,
        fromName: user.displayName || 'Anonymous',
        messageId: message.id,
        requestId: docRef.id,
        text: specialMsgText.trim(),
        createdAt: serverTimestamp()
      });
    });

    setIsSpecialOpen(false);
    setSpecialMsgText('');
    toast({ title: "Request Sent", description: "Your special message is waiting for approval." });
  };

  return (
    <div className="bg-card rounded-3xl shadow-sm border border-border/40 overflow-hidden transition-all hover:shadow-md">
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Avatar className="h-10 w-10 ring-1 ring-primary/10 cursor-pointer transition-transform hover:scale-105" onClick={onChatDirect}>
            <AvatarImage src={`https://picsum.photos/seed/${message.senderId}/100/100`} />
            <AvatarFallback>{message.senderName?.[0] || 'U'}</AvatarFallback>
          </Avatar>
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold leading-none cursor-pointer hover:text-primary transition-colors" onClick={onChatDirect}>{message.senderName}</span>
              {isOwn && <span className="bg-primary/10 text-primary text-[9px] px-1.5 py-0.5 rounded-full font-bold">YOU</span>}
              {hasSpecial && <Star className="h-3 w-3 text-accent fill-accent animate-pulse" />}
            </div>
            <span className="text-[10px] text-muted-foreground mt-1">{format(date, 'd MMM, h:mm a')}</span>
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground rounded-full cursor-pointer">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-2xl p-2 w-48 shadow-xl">
            {!isOwn && (
              <>
                <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={onChatDirect}>
                  <MessageSquare className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-xs">Chat Directly</span>
                </DropdownMenuItem>
                {!isFriend && (
                  <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={handleAddFriend}>
                    <UserPlus className="h-4 w-4 text-primary" />
                    <span className="font-semibold text-xs">Add as Friend</span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={() => setIsSpecialOpen(true)}>
                  <Star className="h-4 w-4 text-accent" />
                  <span className="font-semibold text-xs">Special Message</span>
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={() => toast({ title: "Feature coming soon", description: "Sharing is not yet available." })}>
              <Share2 className="h-4 w-4 text-muted-foreground" />
              <span className="font-semibold text-xs">Share Post</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="px-4 pb-2">
        {message.text && <p className="text-sm leading-relaxed text-foreground/90 whitespace-pre-wrap mb-4">{message.text}</p>}
        {message.imageUrl && (
          <div className="relative rounded-2xl overflow-hidden mb-4 aspect-video bg-muted group cursor-pointer" onClick={() => toast({ title: "Image Zoom", description: "Zooming coming soon!" })}>
            <Image src={message.imageUrl} alt="Update" fill className="object-cover transition-transform duration-500 group-hover:scale-105" unoptimized />
          </div>
        )}
      </div>

      <div className="px-4 py-3 flex items-center justify-between border-t border-border/30 bg-muted/5">
        <div className="flex items-center gap-5">
          <button onClick={handleLike} className={cn("flex items-center gap-2 transition-all active:scale-90 cursor-pointer", isLiked ? "text-primary" : "text-muted-foreground hover:text-primary")}>
            <Heart className={cn("h-4 w-4", isLiked && "fill-current scale-110")} />
            <span className="text-xs font-semibold">{likes.length}</span>
          </button>
          
          <Dialog open={isCommentsOpen} onOpenChange={setIsCommentsOpen}>
            <DialogTrigger asChild>
              <button className="flex items-center gap-2 text-muted-foreground hover:text-primary group cursor-pointer">
                <MessageCircle className="h-4 w-4 group-hover:scale-110 transition-transform" />
                <span className="text-xs font-semibold">{comments.length}</span>
              </button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px] h-[70vh] flex flex-col p-0 rounded-[2.5rem]">
              <DialogHeader className="p-6 border-b"><DialogTitle className="text-center font-headline">Comments</DialogTitle></DialogHeader>
              <ScrollArea className="flex-1 p-6">
                <div className="space-y-6">
                  {comments.length === 0 ? (
                    <p className="text-center text-muted-foreground py-10">No comments yet.</p>
                  ) : (
                    comments.map((comment) => (
                      <div key={comment.id} className="flex gap-4">
                        <Avatar className="h-8 w-8"><AvatarImage src={`https://picsum.photos/seed/${comment.senderId}/80/80`} /><AvatarFallback>{comment.senderName?.[0]}</AvatarFallback></Avatar>
                        <div className="flex-1"><div className="bg-muted/40 p-3 rounded-2xl"><p className="text-xs font-bold mb-1 text-primary">{comment.senderName}</p><p className="text-sm">{comment.text}</p></div></div>
                      </div>
                    ))
                  )}
                </div>
              </ScrollArea>
              <div className="p-6 border-t flex gap-3"><Input placeholder="Comment..." value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handlePostComment()} className="rounded-full" /><Button size="icon" className="rounded-full cursor-pointer" onClick={handlePostComment} disabled={!commentText.trim()}><Send className="h-4 w-4" /></Button></div>
            </DialogContent>
          </Dialog>

          {hasSpecial && (
            <button 
              onClick={() => setIsSpecialListOpen(true)}
              className="flex items-center gap-1.5 text-accent animate-pulse cursor-pointer hover:opacity-80 transition-opacity"
            >
              <Star className="h-4 w-4 fill-current" />
              <span className="text-[10px] font-black uppercase tracking-widest">{specialMessages.length} Special</span>
            </button>
          )}
        </div>
      </div>

      <Dialog open={isSpecialOpen} onOpenChange={setIsSpecialOpen}>
        <DialogContent className="rounded-3xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Star className="h-5 w-5 text-accent" /> Special Message</DialogTitle>
          </DialogHeader>
          <div className="py-4">
            <Textarea placeholder="Write a special message to the creator..." value={specialMsgText} onChange={(e) => setSpecialMsgText(e.target.value)} className="min-h-[100px] rounded-2xl" />
            <p className="text-[10px] text-muted-foreground mt-3 bg-muted/50 p-3 rounded-xl">This message will only be visible on the post once the creator accepts it.</p>
          </div>
          <DialogFooter>
            <Button className="w-full rounded-2xl bg-accent text-accent-foreground font-bold h-12 cursor-pointer shadow-lg shadow-accent/20" onClick={handleSendSpecial} disabled={!specialMsgText.trim()}>Send Request</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSpecialListOpen} onOpenChange={setIsSpecialListOpen}>
        <DialogContent className="rounded-3xl max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Star className="h-5 w-5 text-accent" /> Special Highlights</DialogTitle>
          </DialogHeader>
          <ScrollArea className="max-h-[60vh] py-4">
            <div className="space-y-4">
              {specialMessages.map((sm) => (
                <div key={sm.id} className="bg-accent/5 border-l-4 border-accent p-4 rounded-r-2xl animate-in slide-in-from-left-2 fade-in duration-500">
                  <div className="flex items-center gap-2 mb-2">
                    <Avatar className="h-6 w-6"><AvatarImage src={`https://picsum.photos/seed/${sm.senderId}/80/80`} /><AvatarFallback>{sm.senderName?.[0]}</AvatarFallback></Avatar>
                    <span className="text-[10px] font-bold text-accent uppercase tracking-wider">{sm.senderName}</span>
                  </div>
                  <p className="text-sm italic text-foreground/80 leading-snug">"{sm.text}"</p>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
