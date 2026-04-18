
"use client";

import { useState } from 'react';
import { format } from 'date-fns';
import Image from 'next/image';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { MoreHorizontal, Heart, MessageCircle, Share2, UserPlus, Star, MessageSquare, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { 
  useFirestore, 
  useUser, 
  useCollection, 
  useMemoFirebase,
  setDocumentNonBlocking,
  deleteDocumentNonBlocking,
  addDocumentNonBlocking,
} from '@/firebase';
import { collection, doc, serverTimestamp, query, orderBy, where, addDoc } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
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
    const friendshipId = [user.uid, message.senderId].sort().join('_');
    setDocumentNonBlocking(doc(firestore, 'friendships', friendshipId), {
      uids: [user.uid, message.senderId],
      status: 'pending',
      createdAt: serverTimestamp()
    }, { merge: true });
    addDocumentNonBlocking(collection(firestore, 'users', message.senderId, 'notifications'), {
      type: 'friend_request',
      fromId: user.uid,
      fromName: user.displayName || 'Someone',
      createdAt: serverTimestamp()
    });
    toast({ title: "Follow Request Sent", description: `You sent a request to ${message.senderName}.` });
  };

  const handleSendSpecial = () => {
    if (!user || !firestore || !specialMsgText.trim() || isOwn) return;
    addDoc(collection(firestore, 'messages', message.id, 'specialRequests'), {
      senderId: user.uid,
      senderName: user.displayName || 'Anonymous',
      text: specialMsgText.trim(),
      status: 'pending',
      createdAt: serverTimestamp()
    }).then((docRef) => {
      addDocumentNonBlocking(collection(firestore, 'users', message.senderId, 'notifications'), {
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
    toast({ title: "Special Request Sent", description: "Waiting for creator's approval." });
  };

  return (
    <div className="bg-card rounded-[2.5rem] shadow-sm border border-border/40 overflow-hidden transition-all hover:shadow-lg animate-in fade-in zoom-in-95 duration-500">
      <div className="p-5 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Avatar className="h-12 w-12 ring-2 ring-primary/10 cursor-pointer" onClick={onChatDirect}>
            <AvatarImage src={`https://picsum.photos/seed/${message.senderId}/120/120`} />
            <AvatarFallback className="font-black">{message.senderName?.[0]}</AvatarFallback>
          </Avatar>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-black cursor-pointer hover:text-primary transition-colors" onClick={onChatDirect}>{message.senderName}</span>
              {hasSpecial && <Star className="h-4 w-4 text-accent fill-accent animate-pulse" />}
            </div>
            <span className="text-[10px] text-muted-foreground uppercase tracking-widest">{format(date, 'd MMM, h:mm a')}</span>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="rounded-full cursor-pointer"><MoreHorizontal className="h-5 w-5" /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="rounded-2xl p-2 w-48 shadow-xl">
            {!isOwn && (
              <>
                <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={onChatDirect}><MessageSquare className="h-4 w-4" /> Direct Message</DropdownMenuItem>
                {!isFriend && <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={handleAddFriend}><UserPlus className="h-4 w-4" /> Follow Member</DropdownMenuItem>}
                <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={() => setIsSpecialOpen(true)}><Star className="h-4 w-4" /> Send Special</DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem className="rounded-xl py-3 cursor-pointer gap-3" onClick={() => toast({ title: "Share", description: "Sharing features coming soon!" })}><Share2 className="h-4 w-4" /> Share Update</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="px-6 pb-4">
        {message.text && <p className="text-base leading-relaxed text-foreground/90 whitespace-pre-wrap mb-4">{message.text}</p>}
        {message.imageUrl && (
          <div className="relative rounded-3xl overflow-hidden aspect-video bg-muted group cursor-pointer">
            <Image src={message.imageUrl} alt="Update" fill className="object-cover transition-transform group-hover:scale-105" unoptimized />
          </div>
        )}
      </div>

      <div className="px-6 py-4 flex items-center gap-6 border-t border-border/10 bg-muted/5">
        <button onClick={handleLike} className={cn("flex items-center gap-2 transition-all active:scale-75 cursor-pointer", isLiked ? "text-primary" : "text-muted-foreground")}>
          <Heart className={cn("h-5 w-5", isLiked && "fill-current")} />
          <span className="text-sm font-black">{likes.length}</span>
        </button>
        <button onClick={() => setIsCommentsOpen(true)} className="flex items-center gap-2 text-muted-foreground cursor-pointer transition-all active:scale-75">
          <MessageCircle className="h-5 w-5" />
          <span className="text-sm font-black">{comments.length}</span>
        </button>
        {hasSpecial && (
          <button onClick={() => setIsSpecialListOpen(true)} className="flex items-center gap-2 text-accent animate-pulse cursor-pointer transition-all active:scale-95">
            <Star className="h-5 w-5 fill-current" /><span className="text-[10px] font-black uppercase">SPECIALS</span>
          </button>
        )}
      </div>

      <Dialog open={isCommentsOpen} onOpenChange={setIsCommentsOpen}>
        <DialogContent className="sm:max-w-[500px] h-[70vh] flex flex-col p-0 rounded-3xl">
          <DialogHeader className="p-6 border-b"><DialogTitle className="text-xl font-black text-center">Responses</DialogTitle></DialogHeader>
          <ScrollArea className="flex-1 p-6">
            <div className="space-y-6">
              {comments.length === 0 && <p className="text-center text-muted-foreground py-10">No responses yet. Be the first!</p>}
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-4">
                  <Avatar className="h-9 w-9"><AvatarImage src={`https://picsum.photos/seed/${comment.senderId}/80/80`} /></Avatar>
                  <div className="bg-muted/40 p-4 rounded-2xl flex-1"><p className="text-[10px] font-black uppercase text-primary mb-1">{comment.senderName}</p><p className="text-sm">{comment.text}</p></div>
                </div>
              ))}
            </div>
          </ScrollArea>
          <div className="p-6 border-t flex gap-2"><Input placeholder="Reply..." value={commentText} onChange={(e) => setCommentText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handlePostComment()} className="rounded-full bg-muted/50 border-none" /><Button size="icon" className="rounded-full cursor-pointer" onClick={handlePostComment} disabled={!commentText.trim()}><Send className="h-5 w-5" /></Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={isSpecialOpen} onOpenChange={setIsSpecialOpen}>
        <DialogContent className="rounded-3xl max-w-sm p-6 shadow-2xl">
          <DialogHeader><DialogTitle className="flex items-center gap-2 font-black"><Star className="h-6 w-6 text-accent" /> Special Note</DialogTitle></DialogHeader>
          <Textarea placeholder="Share something premium with the creator..." value={specialMsgText} onChange={(e) => setSpecialMsgText(e.target.value)} className="min-h-[120px] rounded-2xl bg-muted/20" />
          <DialogFooter><Button className="w-full rounded-2xl bg-accent text-accent-foreground font-black cursor-pointer h-12" onClick={handleSendSpecial} disabled={!specialMsgText.trim()}>SEND REQUEST</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isSpecialListOpen} onOpenChange={setIsSpecialListOpen}>
        <DialogContent className="rounded-3xl max-w-md p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="p-6 bg-accent/10 border-b border-accent/20"><DialogTitle className="flex items-center gap-2 text-accent font-black"><Star className="h-7 w-7 fill-accent" /> Special Highlights</DialogTitle></DialogHeader>
          <ScrollArea className="max-h-[60vh] p-6">
            <div className="space-y-4">
              {specialMessages.map((sm) => (
                <div key={sm.id} className="bg-accent/5 border-l-4 border-accent p-5 rounded-r-2xl shadow-sm">
                  <div className="flex items-center gap-2 mb-2"><Avatar className="h-6 w-6"><AvatarImage src={`https://picsum.photos/seed/${sm.senderId}/60/60`} /></Avatar><span className="text-[10px] font-black text-accent uppercase">{sm.senderName}</span></div>
                  <p className="text-sm font-bold italic leading-relaxed">"{sm.text}"</p>
                </div>
              ))}
            </div>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </div>
  );
}
